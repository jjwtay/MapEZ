import type { TileGrid } from "@mapez/client-core";
import type { ArcGISService, ArcGISSublayer, LoadOptions } from "../types.js";
import { isRecord } from "./is-record.js";
import { loadJson, serviceUrl } from "./requests.js";

const numberOf = (value: unknown, otherwise: number): number =>
  typeof value === "number" ? value : otherwise;

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

const recordsOf = (value: unknown): readonly Readonly<Record<string, unknown>>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** Web mercator has had several numbers. */
const WEB_MERCATOR = new Set([102100, 102113, 900913]);

const wkidOf = (system: Readonly<Record<string, unknown>>): number => {
  const wkid = numberOf(system["latestWkid"], numberOf(system["wkid"], 0));
  return WEB_MERCATOR.has(wkid) ? 3857 : wkid;
};

/** How far two scales can be apart and still be the same, since servers round them. */
const SAME_SCALE = 1.01;

/** Whether something with limits is shown at a scale. */
export const isShownAt = (
  { minScale, maxScale }: Pick<ArcGISSublayer, "minScale" | "maxScale">,
  scale: number,
): boolean =>
  (minScale === 0 || scale <= minScale * SAME_SCALE) &&
  (maxScale === 0 || scale * SAME_SCALE >= maxScale);

function tilesOf(service: Readonly<Record<string, unknown>>): TileGrid | undefined {
  const info = service["tileInfo"];
  if (service["singleFusedMapCache"] !== true || !isRecord(info)) {
    return undefined;
  }
  // The tiles of some image services are numbers, such as heights, which no browser can show.
  if (/^(lerc|cntz)/i.test(String(info["format"]))) {
    return undefined;
  }
  const origin = recordOf(info["origin"]);
  // A service can list levels that it has no tiles of.
  const limits = {
    minScale: numberOf(service["minScale"], 0),
    maxScale: numberOf(service["maxScale"], 0),
  };
  return {
    id: "tiles",
    crs: `EPSG:${wkidOf(recordOf(info["spatialReference"]))}`,
    levels: recordsOf(info["lods"])
      .filter(({ scale }) => isShownAt(limits, numberOf(scale, 0)))
      .map(({ level, resolution }) => ({
        id: String(level),
        resolution: numberOf(resolution, 0),
        corner: [numberOf(origin["x"], Number.NaN), numberOf(origin["y"], Number.NaN)],
        tileSize: [numberOf(info["cols"], 256), numberOf(info["rows"], 256)],
      })),
  };
}

/** The text of HTML, which some services have links in. */
const textOf = (html: unknown): string =>
  typeof html === "string"
    ? new DOMParser().parseFromString(html, "text/html").body.textContent.trim()
    : "";

/** Reads the description of a service. */
function describe(url: string, service: Readonly<Record<string, unknown>>): ArcGISService {
  return {
    url,
    capabilities: String(service["capabilities"]).split(","),
    copyright: textOf(service["copyrightText"]),
    maxSize: [numberOf(service["maxImageWidth"], 2048), numberOf(service["maxImageHeight"], 2048)],
    sublayers: recordsOf(service["layers"]).map((layer) => ({
      id: numberOf(layer["id"], -1),
      name: String(layer["name"]),
      children: Array.isArray(layer["subLayerIds"]) ? layer["subLayerIds"].map(Number) : [],
      minScale: numberOf(layer["minScale"], 0),
      maxScale: numberOf(layer["maxScale"], 0),
    })),
    bands: Array.isArray(service["bandNames"]) ? service["bandNames"].map(String) : [],
    tiles: tilesOf(service),
  };
}

/**
 * Loads the description of a map service or an image service, along with the login for its server.
 *
 * @param url - The address of the service, such as
 * `https://example.com/arcgis/rest/services/Roads/MapServer`. What is in its query goes along with each
 * request.
 * @param options - How to load it.
 * @returns What the service has, for an {@link ArcGISMap} or an {@link ArcGISImage}.
 * @throws When the server cannot be asked or has an error, or {@link RefusedError} when it wants
 * another login. The promise is rejected.
 */
export const loadService = async (
  url: string,
  { signal }: LoadOptions = {},
): Promise<ArcGISService> =>
  describe(url, await loadJson(serviceUrl(url, "", { f: "json" }), signal));
