import { defineElements, type NamedElementClass } from "@mapez/element-core";
import { ArcGISFeatureLayerElement } from "./elements/arcgis-feature-layer-element.js";
import { ArcGISImageLayerElement } from "./elements/arcgis-image-layer-element.js";
import { ArcGISMapLayerElement } from "./elements/arcgis-map-layer-element.js";
import { MapElement } from "./elements/map-element.js";
import { TileLayerElement } from "./elements/tile-layer-element.js";
import { WMSTileLayerElement } from "./elements/wms-tile-layer-element.js";

/** Every element class of this package. */
const ELEMENTS: readonly NamedElementClass[] = [
  ArcGISFeatureLayerElement,
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  MapElement,
  TileLayerElement,
  WMSTileLayerElement,
];

/**
 * Registers the elements of this package under their tag names, such as
 * `<cesium-map>`. Tags that are already registered are skipped, so calling it
 * more than once is safe.
 *
 * To register them by importing a module instead, import
 * `@mapez/cesium-wc/define`.
 *
 * @param registry - The registry to define the elements in.
 * @defaultValue `registry`: the global `customElements`.
 *
 * @example
 * ```ts
 * import "cesium/Build/Cesium/Widgets/widgets.css";
 * import { defineCesiumElements } from "@mapez/cesium-wc";
 *
 * defineCesiumElements();
 * ```
 */
export function defineCesiumElements(
  registry: Pick<CustomElementRegistry, "get" | "define"> = customElements,
): void {
  defineElements(ELEMENTS, registry);
}
