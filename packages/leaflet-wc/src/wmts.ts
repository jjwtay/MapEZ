/**
 * `<leaflet-wmts-tile-layer>`, for the tiles of a WMTS server. It is on its own, since what reads
 * the description of a server would make each app larger.
 *
 * @packageDocumentation
 * @module @mapez/leaflet-wc/wmts
 */
export { defineWMTSElement } from "./define-wmts-element.js";
export { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";
