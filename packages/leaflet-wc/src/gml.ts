/**
 * Reads the answers of WMS servers that have no GeoJSON: GML, and the XML of ArcGIS Server. It needs
 * `@wms-ts/feature-info`, `@gml-ts/parser` and `@xmlez/adapter-domparser`, which are only for this
 * module.
 *
 * @packageDocumentation
 * @module @mapez/leaflet-wc/gml
 */
export { readGml } from "./internal/read-gml.js";
