import { ArcGISFeatureLayerElement } from "./elements/arcgis-feature-layer-element.js";
import { ArcGISImageLayerElement } from "./elements/arcgis-image-layer-element.js";
import { ArcGISMapLayerElement } from "./elements/arcgis-map-layer-element.js";
import { CanvasLayerElement } from "./elements/canvas-layer-element.js";
import { CircleElement } from "./elements/circle-element.js";
import { CircleMarkerElement } from "./elements/circle-marker-element.js";
import { ImageOverlayElement } from "./elements/image-overlay-element.js";
import { MapElement } from "./elements/map-element.js";
import { MarkerElement } from "./elements/marker-element.js";
import { PaneElement } from "./elements/pane-element.js";
import { PolygonElement } from "./elements/polygon-element.js";
import { PolylineElement } from "./elements/polyline-element.js";
import { PopupElement } from "./elements/popup-element.js";
import { RectangleElement } from "./elements/rectangle-element.js";
import { SVGOverlayElement } from "./elements/svg-overlay-element.js";
import { TileLayerElement } from "./elements/tile-layer-element.js";
import { TooltipElement } from "./elements/tooltip-element.js";
import { VideoOverlayElement } from "./elements/video-overlay-element.js";
import { WMSTileLayerElement } from "./elements/wms-tile-layer-element.js";
import { WMSWorkerLayerElement } from "./elements/wms-worker-layer-element.js";
import { WMTSWorkerLayerElement } from "./elements/wmts-worker-layer-element.js";

/** Every element class this package defines; each has its tag name as `elementName`. */
const ELEMENTS: readonly (CustomElementConstructor & { readonly elementName: string })[] = [
  MapElement,
  PaneElement,
  TileLayerElement,
  WMSTileLayerElement,
  WMSWorkerLayerElement,
  WMTSWorkerLayerElement,
  ArcGISFeatureLayerElement,
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  CanvasLayerElement,
  ImageOverlayElement,
  VideoOverlayElement,
  SVGOverlayElement,
  MarkerElement,
  PolylineElement,
  PolygonElement,
  RectangleElement,
  CircleMarkerElement,
  CircleElement,
  PopupElement,
  TooltipElement,
];

/**
 * Registers the elements in this package under their tag names, such as
 * `<leaflet-map>`. Only `<leaflet-wmts-tile-layer>` is not among them, which
 * needs other packages: see `@mapez/leaflet-wc/wmts`. Tags that are already registered are skipped, so calling
 * it more than once is safe.
 *
 * To register them by importing a module instead, import
 * `@mapez/leaflet-wc/define`.
 *
 * @param registry - The registry to define the elements in.
 * @defaultValue `registry`: the global `customElements`.
 *
 * @example
 * ```ts
 * import "leaflet/dist/leaflet.css";
 * import { defineLeafletElements } from "@mapez/leaflet-wc";
 *
 * defineLeafletElements();
 * ```
 */
export function defineLeafletElements(
  registry: Pick<CustomElementRegistry, "get" | "define"> = customElements,
): void {
  for (const element of ELEMENTS) {
    if (!registry.get(element.elementName)) {
      registry.define(element.elementName, element);
    }
  }
}
