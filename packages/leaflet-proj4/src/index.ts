/**
 * Leaflet 2 maps in any projection that proj4js knows.
 *
 * @packageDocumentation
 * @module @mapez/leaflet-proj4
 */
export { createProj4CRS } from "./internal/create-proj4-crs.js";
export type {
  GeographicArea,
  Proj4CRSBounds,
  Proj4CRSOptions,
  ProjectedBounds,
  ProjectedPoint,
} from "./types.js";
