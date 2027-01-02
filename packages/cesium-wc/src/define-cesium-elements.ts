import { defineElements, type NamedElementClass } from "@mapez/element-core";
import { ArcGISFeatureLayerElement } from "./elements/arcgis-feature-layer-element.js";
import { ArcGISImageLayerElement } from "./elements/arcgis-image-layer-element.js";
import { ArcGISMapLayerElement } from "./elements/arcgis-map-layer-element.js";
import { MapElement } from "./elements/map-element.js";
import { MarkerElement } from "./elements/marker-element.js";
import { PopupElement } from "./elements/popup-element.js";
import { TileLayerElement } from "./elements/tile-layer-element.js";
import { WMSTileLayerElement } from "./elements/wms-tile-layer-element.js";

/** Every element class of this package. */
const ELEMENTS: readonly NamedElementClass[] = [
  ArcGISFeatureLayerElement,
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  MapElement,
  MarkerElement,
  PopupElement,
  TileLayerElement,
  WMSTileLayerElement,
];

/**
 * The class of each element by its tag name. This package adds them to the `HTMLElementTagNameMap` of
 * TypeScript, so that `document.querySelector("cesium-map")` gives a {@link MapElement}. The tag
 * `cesium-wmts-tile-layer` gets there with `@mapez/cesium-wc/define-wmts` or `@mapez/cesium-wc/wmts`.
 */
export interface CesiumElementTagNameMap {
  /** `<cesium-arcgis-feature-layer>`. */
  "cesium-arcgis-feature-layer": ArcGISFeatureLayerElement;
  /** `<cesium-arcgis-image-layer>`. */
  "cesium-arcgis-image-layer": ArcGISImageLayerElement;
  /** `<cesium-arcgis-map-layer>`. */
  "cesium-arcgis-map-layer": ArcGISMapLayerElement;
  /** `<cesium-map>`. */
  "cesium-map": MapElement;
  /** `<cesium-marker>`. */
  "cesium-marker": MarkerElement;
  /** `<cesium-popup>`. */
  "cesium-popup": PopupElement;
  /** `<cesium-tile-layer>`. */
  "cesium-tile-layer": TileLayerElement;
  /** `<cesium-wms-tile-layer>`. */
  "cesium-wms-tile-layer": WMSTileLayerElement;
}

declare global {
  interface HTMLElementTagNameMap extends CesiumElementTagNameMap {}
}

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
