import {
  Bounds,
  type Coords,
  type GridLayer,
  LatLngBounds,
  type LatLngExpression,
  type LeafletMap,
  type Point,
  type TileLayer,
  type WMSTileLayer,
} from "leaflet";
import { isRecord } from "./is-record.js";
import { boxAt, crsOf } from "./map-grid.js";

/** Something that a server has at a place. It has the same form for each kind of server. */
export interface LayerFeature {
  /** The layer that it is of, as far as the answer says. */
  readonly layer?: string | undefined;
  /** What tells it from others, if the server has that. */
  readonly id?: string | number | undefined;
  /** What the server says about it, by name. */
  readonly properties: Readonly<Record<string, unknown>>;
  /**
   * The feature as the server gave it, such as of GeoJSON. Its geometry is there, often in the
   * reference system of the map and not in degrees.
   */
  readonly source: unknown;
}

/**
 * Reads the answer of a server into features.
 *
 * @param text - The answer, which is not empty and not an error.
 * @param type - What the server says that it is, such as `text/html`.
 * @returns The features. An empty list is no hit.
 */
export type ReadInfo = (
  text: string,
  type: string,
) => readonly LayerFeature[] | PromiseLike<readonly LayerFeature[]>;

/** Options of `featuresAt`. */
export interface FeaturesAtOptions {
  /** Stops the request. */
  readonly signal?: AbortSignal | undefined;
}

/** What to ask a WMS for. */
export interface FeatureInfoOptions {
  readonly infoFormat?: string | undefined;
  readonly queryLayers?: string | undefined;
  readonly featureCount?: number | undefined;
  /** Called on these options, since it can be a method of an element. */
  readInfo?(...answer: Parameters<ReadInfo>): ReturnType<ReadInfo>;
}

/** How many features each answer has at most. */
export const FEATURE_COUNT = 10;

/** A tile, and a place in it. */
export interface TilePoint {
  readonly coords: Coords;
  /** From 0 at the left and at the top to 1. */
  readonly at: Point;
}

/** What makes up for the last digits that are lost between a pixel, its degrees and a pixel again. */
const ROUNDING = 1e-6;

/** The pixel of an image that a part of its width or height is at. */
export const pixelAt = (part: number, length: number): number =>
  Math.min(Math.floor(part * length + ROUNDING), length - 1);

/** The tile of a layer that shows a place, if there is one. */
export function tileAt(
  layer: GridLayer,
  map: LeafletMap,
  latLng: LatLngExpression,
): TilePoint | undefined {
  const { options } = layer;
  const shown = Math.round(map.getZoom());
  const place = map.wrapLatLng(latLng);
  if (
    shown < (options.minZoom ?? -Infinity) ||
    shown > (options.maxZoom ?? Infinity) ||
    (options.noWrap && !place.equals(latLng))
  ) {
    return undefined;
  }
  const { minNativeZoom = -Infinity, maxNativeZoom = Infinity, bounds } = options;
  const z = Math.min(Math.max(shown, minNativeZoom), maxNativeZoom);
  const size = layer.getTileSize();
  const point = map.project(place, z);
  const coords = Object.assign(point.unscaleBy(size).floor(), { z });
  const northWest = coords.scaleBy(size);
  const corners = [northWest, northWest.add(size)].map((corner) => map.unproject(corner, z));
  if (bounds && !new LatLngBounds(bounds).overlaps(new LatLngBounds(corners))) {
    return undefined;
  }
  return { coords, at: point.subtract(northWest).unscaleBy(size) };
}

// The request --------------------------------------------------------------

/** The URL that asks about a pixel of a tile: that of its image, with what GetFeatureInfo adds. */
function infoUrl(
  layer: WMSTileLayer,
  { coords, at }: TilePoint,
  { infoFormat, queryLayers, featureCount }: Required<Omit<FeatureInfoOptions, "readInfo">>,
): string {
  const url = new URL(layer.getTileUrl(coords));
  const { version, width, height } = layer.wmsParams;
  const [column, row] = Number.parseFloat(String(version)) >= 1.3 ? ["i", "j"] : ["x", "y"];
  const parameters = {
    request: "GetFeatureInfo",
    query_layers: queryLayers,
    info_format: infoFormat,
    feature_count: featureCount,
    [column]: pixelAt(at.x, Number(width)),
    [row]: pixelAt(at.y, Number(height)),
  };
  // `exceptions` is for images, where an error can be one too.
  const replaced = new Set(["exceptions", ...Object.keys(parameters)]);
  const kept = [...url.searchParams].filter(([name]) => !replaced.has(name.toLowerCase()));
  const added = Object.entries(parameters).map(([name, value]) => [
    layer.options.uppercase ? name.toUpperCase() : name,
    String(value),
  ]);
  url.search = new URLSearchParams([...kept, ...added]).toString();
  return url.href;
}

/** A place in a tile, to ask a WMS about that does not draw the tile. */
interface WMSPlace extends Omit<FeatureInfoOptions, "readInfo"> {
  readonly map: LeafletMap;
  readonly place: TilePoint;
  /** The size of the tile, in pixels. */
  readonly size: Point;
}

/** The URL that asks a WMS about a pixel of a tile of another server. */
export function wmsInfoUrl(
  service: string,
  { map, place: { coords, at }, size, infoFormat, queryLayers, featureCount }: WMSPlace,
): string {
  const crs = crsOf(map);
  const northWest = coords.scaleBy(size);
  const url = new URL(service, document.baseURI);
  const parameters = {
    service: "WMS",
    // In later versions, the order of the coordinates depends on the reference system.
    version: "1.1.1",
    request: "GetFeatureInfo",
    layers: queryLayers,
    query_layers: queryLayers,
    styles: "",
    format: "image/png",
    srs: crs.code,
    bbox: boxAt(crs, new Bounds(northWest, northWest.add(size)), coords.z).join(","),
    width: size.x,
    height: size.y,
    x: pixelAt(at.x, size.x),
    y: pixelAt(at.y, size.y),
    info_format: infoFormat,
    feature_count: featureCount ?? FEATURE_COUNT,
  };
  for (const [name, value] of Object.entries(parameters)) {
    url.searchParams.set(name, String(value));
  }
  return url.href;
}

/** What requests have in common with those for the images of a layer. */
export function requestOptions(layer: TileLayer, signal?: AbortSignal): RequestInit {
  const { crossOrigin, referrerPolicy } = layer.options;
  return {
    ...(signal && { signal }),
    ...(crossOrigin === "use-credentials" && { credentials: "include" }),
    ...(referrerPolicy && { referrerPolicy }),
  };
}

/** What is known of an answer before it is there. */
interface InfoRequest {
  /** What kind of server it is, for messages. */
  readonly server: "WMS" | "WMTS";
  readonly infoFormat: string;
  /** The names of the layers that are asked. */
  readonly layers: readonly string[];
  /** Can have a `readInfo`. */
  readonly reader: FeatureInfoOptions;
  readonly init: RequestInit;
}

/** Asks a server what is at a place, and reads its answer. */
export async function loadFeatures(
  url: string,
  { server, infoFormat, layers, reader, init }: InfoRequest,
): Promise<readonly LayerFeature[]> {
  const { text, type = infoFormat } = await fetchText(url, server, init);
  if (text.trim() === "") {
    return [];
  }
  const features = await (reader.readInfo?.(text, type) ?? readJson(text, type, server));
  return features.map((feature) => withLayer(feature, layers));
}

/**
 * Asks a WMS what is at a place, as its tile there shows it.
 *
 * @returns The features, or `undefined` when the layer has no tile there.
 */
export function askWms(
  layer: WMSTileLayer,
  map: LeafletMap,
  latLng: LatLngExpression,
  options: FeatureInfoOptions,
  signal: AbortSignal | undefined,
): Promise<readonly LayerFeature[]> | undefined {
  const tile = tileAt(layer, map, latLng);
  if (!tile) {
    return undefined;
  }
  const {
    infoFormat = "application/json",
    queryLayers = String(layer.wmsParams.layers),
    featureCount = FEATURE_COUNT,
  } = options;
  return loadFeatures(infoUrl(layer, tile, { infoFormat, queryLayers, featureCount }), {
    server: "WMS",
    infoFormat,
    layers: queryLayers.split(","),
    reader: options,
    init: requestOptions(layer, signal),
  });
}

/** An error of the server. It can come after an answer that looks right, as with MapServer. */
const EXCEPTION =
  /<(?:\w+:)?(?:Service)?Exception\b([^>]*)>\s*(?:<(?:\w+:)?ExceptionText\b[^>]*>\s*)?(?:<!\[CDATA\[)?([^<\]]*)/;

async function fetchText(
  url: string,
  server: InfoRequest["server"],
  init: RequestInit,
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

// The answer ---------------------------------------------------------------

/** A feature without what is not known of it. */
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

function readJson(
  text: string,
  type: string,
  server: InfoRequest["server"],
): readonly LayerFeature[] {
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

/** The features in what a plugin of a worker has, which can be of any form. */
export const featuresOfContent = (content: unknown, layer: string): readonly LayerFeature[] =>
  featuresOfGeoJson(content, layer) ?? [
    { layer, properties: isRecord(content) ? content : {}, source: content },
  ];
