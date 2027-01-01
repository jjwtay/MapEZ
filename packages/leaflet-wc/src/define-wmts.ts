/**
 * Importing this module registers `<leaflet-wmts-tile-layer>`. It is not a part of
 * `@mapez/leaflet-wc/define`, because it needs other packages: `@wmts-ts/parser`, `@wmts-ts/request`
 * and `@xmlez/adapter-domparser`.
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

defineWMTSElement();
