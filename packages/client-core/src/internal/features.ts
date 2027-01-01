import type { LayerFeature, LoadFeaturesOptions } from "../types.js";
import { isRecord } from "./is-record.js";

// The form of features -----------------------------------------------------

/**
 * Makes a feature without what is not known of it, for a client of another kind of server.
 *
 * @param feature - The feature. An `id` that is empty counts as none.
 * @returns The feature, with only the keys that have a value.
 */
export const featureOf = ({ layer, id, properties, source }: LayerFeature): LayerFeature => ({
  ...(layer !== undefined && { layer }),
  // GeoServer has an empty one for the pixel of an image.
  ...(id !== undefined && id !== "" && { id }),
  properties,
  source,
});

/** The features of GeoJSON, or `undefined` for anything else. */
function featuresOfGeoJson(value: unknown, layer?: string): readonly LayerFeature[] | undefined {
  if (Array.isArray(value)) {
    const lists = value.map((one) => featuresOfGeoJson(one, layer));
    return lists.every((list) => list !== undefined) ? lists.flat() : undefined;
  }
  if (!isRecord(value)) {
    return undefined;
  }
  if (value["type"] === "FeatureCollection") {
    return featuresOfGeoJson(value["features"], layer);
  }
  if (value["type"] !== "Feature") {
    return undefined;
  }
  const { id, properties } = value;
  return [
    featureOf({
      layer,
      id: typeof id === "number" || typeof id === "string" ? id : undefined,
      properties: isRecord(properties) ? properties : {},
      source: value,
    }),
  ];
}

/**
 * The features in what a layer has, which can be of any form, such as the answer of a plugin of
 * `map-worker`.
 *
 * @param content - GeoJSON, or anything else, which is one feature then.
 * @param layer - The name of the layer.
 * @returns The features.
 */
export const featuresOfContent = (content: unknown, layer: string): readonly LayerFeature[] =>
  featuresOfGeoJson(content, layer) ?? [
    { layer, properties: isRecord(content) ? content : {}, source: content },
  ];

// Answers ------------------------------------------------------------------

/** An error of the server. It can come after an answer that looks right, as with MapServer. */
const EXCEPTION =
  /<(?:\w+:)?(?:Service)?Exception\b([^>]*)>\s*(?:<(?:\w+:)?ExceptionText\b[^>]*>\s*)?(?:<!\[CDATA\[)?([^<\]]*)/;

async function fetchText(
  url: string,
  server: string,
  init: RequestInit | undefined,
): Promise<{ readonly text: string; readonly type?: string }> {
  const response = await fetch(url, init);
  const text = await response.text();
  const [exception, attributes = "", message = ""] = EXCEPTION.exec(text) ?? [];
  if (exception !== undefined) {
    // It can have entities, such as `&#39;`.
    const { body } = new DOMParser().parseFromString(message, "text/html");
    throw new Error(
      `The ${server} server has an error: ${body.textContent.trim() || attributes.trim()}`,
    );
  }
  if (!response.ok) {
    throw new Error(`The ${server} server answers with HTTP status ${response.status}`);
  }
  const type = response.headers.get("content-type");
  return type === null ? { text } : { text, type };
}

/** A feature with the name of its layer as it was asked for, which an answer often has in part. */
function withLayer(feature: LayerFeature, asked: readonly string[]): LayerFeature {
  const { layer, id } = feature;
  const found = asked.find((name) => {
    // GeoServer leaves out the workspace, as in `roads.1` for `topp:roads`.
    const local = name.slice(name.indexOf(":") + 1);
    return layer === undefined
      ? typeof id === "string" && id.startsWith(`${local}.`)
      : layer === name || layer === local;
  });
  const name = found ?? layer ?? (asked.length === 1 ? asked[0] : undefined);
  return name === undefined ? feature : { ...feature, layer: name };
}

function readJson(text: string, type: string, server: string): readonly LayerFeature[] {
  let features: readonly LayerFeature[] | undefined;
  try {
    features = featuresOfGeoJson(JSON.parse(text));
  } catch {
    // It is not JSON.
  }
  if (!features) {
    throw new Error(
      `The ${server} server answers in ${type}, which is not GeoJSON. Set another infoFormat, or a readInfo that reads it`,
    );
  }
  return features;
}

/**
 * Asks a server what is at a place, and reads its answer.
 *
 * @param url - The address that asks it, such as of GetFeatureInfo.
 * @param options - What is known of the answer before it is there; see {@link LoadFeaturesOptions}.
 * @returns The features. Each has the name of its layer as it was asked for, if it can be found.
 * @throws When the server cannot be reached, has an error, or answers in a format that `readInfo`
 * does not read. The promise is rejected.
 */
export async function loadFeatures(
  url: string,
  { server, infoFormat, layers, readInfo, init }: LoadFeaturesOptions,
): Promise<readonly LayerFeature[]> {
  const { text, type = infoFormat } = await fetchText(url, server, init);
  if (text.trim() === "") {
    return [];
  }
  const features = await (readInfo ?? ((...answer) => readJson(...answer, server)))(text, type);
  return features.map((feature) => withLayer(feature, layers));
}
