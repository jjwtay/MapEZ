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

defineWMTSElement();
