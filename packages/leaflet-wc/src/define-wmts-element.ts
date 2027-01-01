import { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";

/**
 * Registers `<leaflet-wmts-tile-layer>`, if it is not registered yet. The
 * other elements are registered by `defineLeafletElements` of
 * `@mapez/leaflet-wc`.
 *
 * To register it by importing a module instead, import
 * `@mapez/leaflet-wc/define-wmts`.
 *
 * @param registry - The registry to define the element in.
 * @defaultValue `registry`: the global `customElements`.
 *
 * @example
 * ```ts
 * import { defineLeafletElements } from "@mapez/leaflet-wc";
 * import { defineWMTSElement } from "@mapez/leaflet-wc/wmts";
 *
 * defineLeafletElements();
 * defineWMTSElement();
 * ```
 */
export function defineWMTSElement(
  registry: Pick<CustomElementRegistry, "get" | "define"> = customElements,
): void {
  const { elementName } = WMTSTileLayerElement;
  if (!registry.get(elementName)) {
    registry.define(elementName, WMTSTileLayerElement);
  }
}
