import { defineElements } from "@mapez/element-core";
import { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";

/**
 * Registers `<cesium-wmts-tile-layer>`, if it is not registered yet. The
 * other elements are registered by `defineCesiumElements` of
 * `@mapez/cesium-wc`.
 *
 * To register it by importing a module instead, import
 * `@mapez/cesium-wc/define-wmts`.
 *
 * @param registry - The registry to define the element in.
 * @defaultValue `registry`: the global `customElements`.
 *
 * @example
 * ```ts
 * import { defineCesiumElements } from "@mapez/cesium-wc";
 * import { defineWMTSElement } from "@mapez/cesium-wc/wmts";
 *
 * defineCesiumElements();
 * defineWMTSElement();
 * ```
 */
export function defineWMTSElement(
  registry: Pick<CustomElementRegistry, "get" | "define"> = customElements,
): void {
  defineElements([WMTSTileLayerElement], registry);
}
