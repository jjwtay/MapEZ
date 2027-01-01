import {
  type LayerFeature,
  loadFeatures,
  type PartOfImage,
  pixelAt,
  type PlaceInImage,
} from "@mapez/client-core";
import { getFeatureInfoUrl } from "@wms-ts/request";
import type { AskWMSImageOptions, AskWMSOptions } from "../types.js";

/** What an answer has without options. */
const DEFAULTS = { infoFormat: "application/json", featureCount: 10 };

/** Asks with an address, and reads the answer. */
const ask = (
  url: string,
  layers: readonly string[],
  { infoFormat = DEFAULTS.infoFormat, readInfo, init }: AskWMSImageOptions,
): Promise<readonly LayerFeature[]> =>
  loadFeatures(url, { server: "WMS", infoFormat, layers, readInfo, init });

/**
 * Asks a WMS server what is at a place. It does not have to be the server that has drawn the map.
 *
 * @param url - The address of the server.
 * @param place - The place in an image of the map, such as `imageAround` of `@mapez/client-core` gives
 * it.
 * @param options - The layers, and what to ask about them.
 * @returns The features. An empty list is none.
 * @throws When the server cannot be asked, or its answer cannot be read. The promise is rejected.
 *
 * @example
 * ```ts
 * import { imageAround, pointIn } from "@mapez/client-core";
 * import { askWMS } from "@mapez/wms-client";
 *
 * const point = pointIn("EPSG:3857", { lat: 52, lng: 5 });
 * const place = imageAround({ crs: "EPSG:3857", point, resolution: 10 });
 * const features = await askWMS("https://example.com/wms", place, { layers: ["roads"] });
 * ```
 */
export async function askWMS(
  url: string,
  { crs, box, width, height, at }: PlaceInImage,
  options: AskWMSOptions,
): Promise<readonly LayerFeature[]> {
  const {
    layers,
    queryLayers = layers,
    version = "1.1.1",
    infoFormat = DEFAULTS.infoFormat,
    featureCount = DEFAULTS.featureCount,
    params = {},
  } = options;
  const address = getFeatureInfoUrl(new URL(url, document.baseURI), {
    version,
    layers,
    queryLayers,
    crs,
    bbox: box,
    width,
    height,
    format: "image/png",
    infoFormat,
    featureCount,
    i: pixelAt(at[0], width),
    j: pixelAt(at[1], height),
    params,
  });
  return ask(address, queryLayers, options);
}

/**
 * Asks a WMS server what is at a place in an image that it has drawn. The question has all parameters
 * of the image, such as its time and its styles.
 *
 * @param url - The address of the image.
 * @param at - The place in the image.
 * @param options - What to ask about the layers.
 * @returns The features. An empty list is none.
 * @throws When `url` is not that of a WMS image, when the server cannot be asked, or when its answer
 * cannot be read. The promise is rejected.
 *
 * @example
 * ```ts
 * const { left, top, width, height } = image.getBoundingClientRect();
 * const at = [(event.clientX - left) / width, (event.clientY - top) / height] as const;
 * const features = await askWMSImage(image.src, at);
 * ```
 */
export async function askWMSImage(
  url: string,
  at: PartOfImage,
  options: AskWMSImageOptions = {},
): Promise<readonly LayerFeature[]> {
  const address = new URL(url, document.baseURI);
  const own = [...address.searchParams];
  const valueOf = (wanted: string): string =>
    own.find(([name]) => name.toLowerCase() === wanted)?.[1] ?? "";
  const [width, height] = [Number(valueOf("width")), Number(valueOf("height"))];
  if (!(width > 0 && height > 0)) {
    throw new Error(`This is not the address of a WMS image: ${url}`);
  }
  const layers = options.queryLayers ?? valueOf("layers").split(",");
  const [column, row] = Number.parseFloat(valueOf("version")) >= 1.3 ? ["i", "j"] : ["x", "y"];
  const parameters = {
    request: "GetFeatureInfo",
    query_layers: layers.join(","),
    info_format: options.infoFormat ?? DEFAULTS.infoFormat,
    feature_count: options.featureCount ?? DEFAULTS.featureCount,
    [column]: pixelAt(at[0], width),
    [row]: pixelAt(at[1], height),
  };
  // `exceptions` is for images, where an error can be one too.
  const replaced = new Set(["exceptions", ...Object.keys(parameters)]);
  const kept = own.filter(([name]) => !replaced.has(name.toLowerCase()));
  // The names are written as those of the image.
  const isUpper = own.some(([name]) => name === "WIDTH");
  const added = Object.entries(parameters).map(([name, value]) => [
    isUpper ? name.toUpperCase() : name,
    String(value),
  ]);
  address.search = new URLSearchParams([...kept, ...added]).toString();
  return ask(address.href, layers, options);
}
