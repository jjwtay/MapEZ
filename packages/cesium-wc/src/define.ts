/**
 * Importing this module registers the elements of `@mapez/cesium-wc`.
 *
 * @example
 * ```ts
 * import "@mapez/cesium-wc/define";
 * ```
 *
 * @packageDocumentation
 * @module @mapez/cesium-wc/define
 */
import { defineCesiumElements } from "./define-cesium-elements.js";

// This also gives the types of this module the tag names, which are declared there.
export type { CesiumElementTagNameMap } from "./define-cesium-elements.js";

defineCesiumElements();
