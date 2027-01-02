import { defineElements, type NamedElementClass } from "@mapez/element-core";
import { ArcGISFeatureLayerElement } from "./elements/arcgis-feature-layer-element.js";
import { ArcGISImageLayerElement } from "./elements/arcgis-image-layer-element.js";
import { ArcGISMapLayerElement } from "./elements/arcgis-map-layer-element.js";
import { AttributionControlElement } from "./elements/attribution-control-element.js";
import { CanvasLayerElement } from "./elements/canvas-layer-element.js";
import { CanvasRendererElement } from "./elements/canvas-renderer-element.js";
import { CircleElement } from "./elements/circle-element.js";
import { CircleMarkerElement } from "./elements/circle-marker-element.js";
import { CustomControlElement } from "./elements/custom-control-element.js";
import { DefaultIconElement } from "./elements/default-icon-element.js";
import { DivIconElement } from "./elements/div-icon-element.js";
import { FeatureGroupElement } from "./elements/feature-group-element.js";
import { FullscreenControlElement } from "./elements/fullscreen-control-element.js";
import { GeoJSONElement } from "./elements/geojson-element.js";
import { IconElement } from "./elements/icon-element.js";
import { ImageOverlayElement } from "./elements/image-overlay-element.js";
import { LayerGroupElement } from "./elements/layer-group-element.js";
import { LayersControlElement } from "./elements/layers-control-element.js";
import { MapElement } from "./elements/map-element.js";
import { MarkerElement } from "./elements/marker-element.js";
import { PaneElement } from "./elements/pane-element.js";
import { PolygonElement } from "./elements/polygon-element.js";
import { PolylineElement } from "./elements/polyline-element.js";
import { PopupElement } from "./elements/popup-element.js";
import { RectangleElement } from "./elements/rectangle-element.js";
import { ScaleControlElement } from "./elements/scale-control-element.js";
import { SVGOverlayElement } from "./elements/svg-overlay-element.js";
import { SVGRendererElement } from "./elements/svg-renderer-element.js";
import { TileLayerElement } from "./elements/tile-layer-element.js";
import { TooltipElement } from "./elements/tooltip-element.js";
import { VideoOverlayElement } from "./elements/video-overlay-element.js";
import { WMSTileLayerElement } from "./elements/wms-tile-layer-element.js";
import { WMSWorkerLayerElement } from "./elements/wms-worker-layer-element.js";
import { WMTSWorkerLayerElement } from "./elements/wmts-worker-layer-element.js";
import { ZoomControlElement } from "./elements/zoom-control-element.js";

/** Every element class this package defines; each has its tag name as `elementName`. */
const ELEMENTS: readonly NamedElementClass[] = [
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
  IconElement,
  DefaultIconElement,
  DivIconElement,
  PolylineElement,
  PolygonElement,
  RectangleElement,
  CircleMarkerElement,
  CircleElement,
  CanvasRendererElement,
  SVGRendererElement,
  LayerGroupElement,
  FeatureGroupElement,
  GeoJSONElement,
  CustomControlElement,
  ScaleControlElement,
  ZoomControlElement,
  AttributionControlElement,
  FullscreenControlElement,
  LayersControlElement,
  PopupElement,
  TooltipElement,
];

/**
 * The class of each element by its tag name. This package adds them to the `HTMLElementTagNameMap` of
 * TypeScript, so that `document.querySelector("leaflet-map")` gives a {@link MapElement}. The tag
 * `leaflet-wmts-tile-layer` gets there with `@mapez/leaflet-wc/define-wmts` or `@mapez/leaflet-wc/wmts`.
 */
export interface LeafletElementTagNameMap {
  /** `<leaflet-map>`. */
  "leaflet-map": MapElement;
  /** `<leaflet-pane>`. */
  "leaflet-pane": PaneElement;
  /** `<leaflet-tile-layer>`. */
  "leaflet-tile-layer": TileLayerElement;
  /** `<leaflet-wms-tile-layer>`. */
  "leaflet-wms-tile-layer": WMSTileLayerElement;
  /** `<leaflet-wms-worker-layer>`. */
  "leaflet-wms-worker-layer": WMSWorkerLayerElement;
  /** `<leaflet-wmts-worker-layer>`. */
  "leaflet-wmts-worker-layer": WMTSWorkerLayerElement;
  /** `<leaflet-arcgis-feature-layer>`. */
  "leaflet-arcgis-feature-layer": ArcGISFeatureLayerElement;
  /** `<leaflet-arcgis-image-layer>`. */
  "leaflet-arcgis-image-layer": ArcGISImageLayerElement;
  /** `<leaflet-arcgis-map-layer>`. */
  "leaflet-arcgis-map-layer": ArcGISMapLayerElement;
  /** `<leaflet-canvas-layer>`. */
  "leaflet-canvas-layer": CanvasLayerElement;
  /** `<leaflet-image-overlay>`. */
  "leaflet-image-overlay": ImageOverlayElement;
  /** `<leaflet-video-overlay>`. */
  "leaflet-video-overlay": VideoOverlayElement;
  /** `<leaflet-svg-overlay>`. */
  "leaflet-svg-overlay": SVGOverlayElement;
  /** `<leaflet-marker>`. */
  "leaflet-marker": MarkerElement;
  /** `<leaflet-icon>`. */
  "leaflet-icon": IconElement;
  /** `<leaflet-default-icon>`. */
  "leaflet-default-icon": DefaultIconElement;
  /** `<leaflet-div-icon>`. */
  "leaflet-div-icon": DivIconElement;
  /** `<leaflet-polyline>`. */
  "leaflet-polyline": PolylineElement;
  /** `<leaflet-polygon>`. */
  "leaflet-polygon": PolygonElement;
  /** `<leaflet-rectangle>`. */
  "leaflet-rectangle": RectangleElement;
  /** `<leaflet-circle-marker>`. */
  "leaflet-circle-marker": CircleMarkerElement;
  /** `<leaflet-circle>`. */
  "leaflet-circle": CircleElement;
  /** `<leaflet-canvas-renderer>`. */
  "leaflet-canvas-renderer": CanvasRendererElement;
  /** `<leaflet-svg-renderer>`. */
  "leaflet-svg-renderer": SVGRendererElement;
  /** `<leaflet-layer-group>`. */
  "leaflet-layer-group": LayerGroupElement;
  /** `<leaflet-feature-group>`. */
  "leaflet-feature-group": FeatureGroupElement;
  /** `<leaflet-geojson>`. */
  "leaflet-geojson": GeoJSONElement;
  /** `<leaflet-control>`. */
  "leaflet-control": CustomControlElement;
  /** `<leaflet-scale-control>`. */
  "leaflet-scale-control": ScaleControlElement;
  /** `<leaflet-zoom-control>`. */
  "leaflet-zoom-control": ZoomControlElement;
  /** `<leaflet-attribution-control>`. */
  "leaflet-attribution-control": AttributionControlElement;
  /** `<leaflet-fullscreen-control>`. */
  "leaflet-fullscreen-control": FullscreenControlElement;
  /** `<leaflet-layers-control>`. */
  "leaflet-layers-control": LayersControlElement;
  /** `<leaflet-popup>`. */
  "leaflet-popup": PopupElement;
  /** `<leaflet-tooltip>`. */
  "leaflet-tooltip": TooltipElement;
}

declare global {
  interface HTMLElementTagNameMap extends LeafletElementTagNameMap {}
}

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
  defineElements(ELEMENTS, registry);
}
