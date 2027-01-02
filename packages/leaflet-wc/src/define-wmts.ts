/**
 * Importing this module registers `<leaflet-wmts-tile-layer>`. It is not a part of
 * `@mapez/leaflet-wc/define`, since what reads the description of a server would make each app larger.
 *
 * @example
 * ```ts
 * import "@mapez/leaflet-wc/define";
 * import "@mapez/leaflet-wc/define-wmts";
 * ```
 *
 * @packageDocumentation
 * @module @mapez/leaflet-wc/define-wmts
 */
import { defineWMTSElement } from "./define-wmts-element.js";

// This also gives the types of this module the tag name, which is declared there.
export type { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";

defineWMTSElement();
