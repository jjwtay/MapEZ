/**
 * Reads the answers of WMS servers that have no GeoJSON: GML, and the XML of ArcGIS Server. It is on
 * its own, since not every app needs the parser.
 *
 * @packageDocumentation
 * @module @mapez/wms-client/gml
 */
export { readGml } from "./internal/read-gml.js";
