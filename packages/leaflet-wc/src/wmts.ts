/**
 * `<leaflet-wmts-tile-layer>`, for the tiles of a WMTS server. It needs `@wmts-ts/parser`,
 * `@wmts-ts/request` and `@xmlez/adapter-domparser`, which are only for this module and for
 * `@mapez/leaflet-wc/define-wmts`.
 *
 * @packageDocumentation
 * @module @mapez/leaflet-wc/wmts
 */
export { defineWMTSElement } from "./define-wmts-element.js";
export { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";
