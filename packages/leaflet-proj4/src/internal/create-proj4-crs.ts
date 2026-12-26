import { ProjectedCRS, Transformation } from "leaflet";
import type { Proj4CRSOptions } from "../types.js";
import { boundsFor } from "./bounds.js";
import { converterFor, shortCode } from "./converter.js";
import { projectionFor } from "./projection.js";
import { resolutionsFor } from "./resolutions.js";

/**
 * Makes a CRS for a Leaflet 2 map from a projection of proj4js.
 *
 * Latitudes and longitudes are WGS 84, whatever the datum of the projection is. The world is
 * shown once: the map does not repeat it to the left and right.
 *
 * @param code - The code of the CRS, which WMS servers are asked for. The long forms, such as
 * `urn:ogc:def:crs:EPSG::3413`, are shortened to `EPSG:3413`.
 * @param options - Where the map is, and the projection if proj4 does not know the code.
 * @returns A class to use as the `crs` option of a map.
 * @throws TypeError if there are both `bounds` and an `area`, or neither.
 * @throws RangeError if the bounds are empty or beside the earth, the projection cannot show the whole area, or the
 * resolutions do not go from the largest to the smallest.
 * @throws Error if proj4 does not know the code or cannot read the definition.
 *
 * @example
 * The Arctic, with the satellite images of NASA:
 * ```ts
 * import { createProj4CRS } from "@mapez/leaflet-proj4";
 * import { LeafletMap, WMSTileLayer } from "leaflet";
 *
 * const crs = createProj4CRS("EPSG:3413", {
 *   definition: "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs",
 *   bounds: [
 *     [-4194304, -4194304],
 *     [4194304, 4194304],
 *   ],
 * });
 * const map = new LeafletMap("map", { crs, center: [90, 0], zoom: 1 });
 * new WMSTileLayer("https://gibs.earthdata.nasa.gov/wms/epsg3413/best/wms.cgi", {
 *   layers: "BlueMarble_NextGeneration",
 *   version: "1.3.0",
 * }).addTo(map);
 * ```
 */
export function createProj4CRS(code: string, options: Proj4CRSOptions): typeof ProjectedCRS {
  const name = shortCode(code);
  const converter = converterFor(name, options.definition);
  const bounds = boundsFor(options, converter);
  const [[minX], [, maxY]] = bounds;
  const [left, top] = options.origin ?? [minX, maxY];
  const resolutions = resolutionsFor(options.resolutions, bounds);

  return class Proj4CRS extends ProjectedCRS {
    static override code = name;
    static override projection = projectionFor(converter, bounds);
    static override transformation = new Transformation(1, -left, -1, top);
    static override resolutions = resolutions;
  };
}
