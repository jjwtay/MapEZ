/**
 * Importing this module registers the elements of `@mapez/leaflet-wc`. Only
 * `<leaflet-wmts-tile-layer>` is in a module of its own, `@mapez/leaflet-wc/define-wmts`.
 *
 * @example
 * ```ts
 * import "@mapez/leaflet-wc/define";
 * ```
 *
 * @packageDocumentation
 * @module @mapez/leaflet-wc/define
 */
import { defineLeafletElements } from "./define-leaflet-elements.js";

defineLeafletElements();
