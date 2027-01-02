/**
 * Importing this module registers `<cesium-wmts-tile-layer>`. It is not a part of
 * `@mapez/cesium-wc/define`, since what reads the description of a server would make each app larger.
 *
 * @example
 * ```ts
 * import "@mapez/cesium-wc/define";
 * import "@mapez/cesium-wc/define-wmts";
 * ```
 *
 * @packageDocumentation
 * @module @mapez/cesium-wc/define-wmts
 */
import { defineWMTSElement } from "./define-wmts-element.js";

// This also gives the types of this module the tag name, which is declared there.
export type { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";

defineWMTSElement();
