/**
 * Types for using the elements as tags in React 19. Importing this module
 * anywhere in a project adds them to React's JSX; it has no code to run.
 *
 * @example
 * ```ts
 * import "@mapez/leaflet-wc/define";
 * import "@mapez/leaflet-wc/react";
 * ```
 *
 * @packageDocumentation
 * @module @mapez/leaflet-wc/react
 */
import type { LoginNeeded } from "@mapez/arcgis-client";
import type { Layer } from "leaflet";
import type { ClassAttributes, DOMAttributes, HTMLAttributes } from "react";
import type { ArcGISFeatureLayerElement } from "./elements/arcgis-feature-layer-element.js";
import type { ArcGISImageLayerElement } from "./elements/arcgis-image-layer-element.js";
import type { ArcGISLayerElement } from "./elements/arcgis-layer-element.js";
import type { ArcGISMapLayerElement } from "./elements/arcgis-map-layer-element.js";
import type { AttributionControlElement } from "./elements/attribution-control-element.js";
import type { CanvasLayerElement } from "./elements/canvas-layer-element.js";
import type { CanvasRendererElement } from "./elements/canvas-renderer-element.js";
import type { CircleElement } from "./elements/circle-element.js";
import type { CircleMarkerElement } from "./elements/circle-marker-element.js";
import type { CustomControlElement } from "./elements/custom-control-element.js";
import type { DefaultIconElement } from "./elements/default-icon-element.js";
import type { DivIconElement } from "./elements/div-icon-element.js";
import type { FeatureGroupElement } from "./elements/feature-group-element.js";
import type { FullscreenControlElement } from "./elements/fullscreen-control-element.js";
import type { GeoJSONElement } from "./elements/geojson-element.js";
import type { GridLayerElement } from "./elements/grid-layer-element.js";
import type { IconElement } from "./elements/icon-element.js";
import type { ImageOverlayElement } from "./elements/image-overlay-element.js";
import type { InteractiveLayerElement } from "./elements/interactive-layer-element.js";
import type { LayerElement } from "./elements/layer-element.js";
import type { LeafletElement } from "./elements/leaflet-element.js";
import type { LayerGroupElement } from "./elements/layer-group-element.js";
import type { LayersControlElement } from "./elements/layers-control-element.js";
import type { MapElement } from "./elements/map-element.js";
import type { MarkerElement } from "./elements/marker-element.js";
import type { PaneElement } from "./elements/pane-element.js";
import type { PolygonElement } from "./elements/polygon-element.js";
import type { PolylineElement } from "./elements/polyline-element.js";
import type { PopupElement } from "./elements/popup-element.js";
import type { RectangleElement } from "./elements/rectangle-element.js";
import type { ScaleControlElement } from "./elements/scale-control-element.js";
import type { SVGOverlayElement } from "./elements/svg-overlay-element.js";
import type { SVGRendererElement } from "./elements/svg-renderer-element.js";
import type { TileLayerElement } from "./elements/tile-layer-element.js";
import type { TooltipElement } from "./elements/tooltip-element.js";
import type { VideoOverlayElement } from "./elements/video-overlay-element.js";
import type { WMSTileLayerElement } from "./elements/wms-tile-layer-element.js";
import type { WMSWorkerLayerElement } from "./elements/wms-worker-layer-element.js";
import type { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";
import type { WMTSWorkerLayerElement } from "./elements/wmts-worker-layer-element.js";
import type { ZoomControlElement } from "./elements/zoom-control-element.js";
import type {
  GroupOverlayEventMap,
  ImageElementEventMap,
  LayerOverlayEventMap,
  LoadingEventMap,
  MapElementEventMap,
  MarkerElementEventMap,
  TileElementEventMap,
} from "./internal/leaflet-events.js";
import type {
  LayerElementEventMap,
  LayerGroupEventMap,
  LayerHitEventMap,
} from "./internal/pointer-events.js";

/**
 * The options of an element, by property name.
 *
 * @typeParam E - The element's class.
 */
export type LeafletElementOptions<E extends HTMLElement> = Partial<
  Pick<
    E,
    Exclude<
      Extract<keyof E, string>,
      | keyof HTMLElement
      | keyof LeafletElement<object>
      | "paneName"
      | "redraw"
      | "mapAt"
      | "featuresAt"
      | "valueAt"
      | "loginNeeded"
    >
  >
>;

/** The handlers of pointer events, which can take an event of a narrower type, as React's do. */
type PointerHandlers<Events extends LayerElementEventMap> = {
  [K in keyof LayerElementEventMap as `on${K}`]?:
    | { bivarianceHack(event: Events[K]): void }["bivarianceHack"]
    | undefined;
};

/** The handlers of events, by the events. */
type Handlers<Events> = {
  [K in keyof Events & string as `on${K}`]?: ((event: Events[K]) => void) | undefined;
};

/**
 * The handlers of an element's own events: `on` and the event's exact name.
 *
 * @typeParam E - The element's class.
 */
export type LeafletElementHandlers<E extends HTMLElement> = (E extends
  | MapElement
  | PaneElement
  | LayerGroupElement
  | FeatureGroupElement
  | ArcGISMapLayerElement
  | ArcGISImageLayerElement
  | ArcGISFeatureLayerElement
  ? {
      /** Called when the server of this layer, or of one inside this element, wants a login. */
      "onleaflet-login-needed"?: ((event: CustomEvent<LoginNeeded>) => void) | undefined;
    }
  : unknown) &
  (E extends LeafletElement<infer T>
    ? {
        /** Called with each Leaflet object the element creates, as `event.detail`. */
        "onleaflet-ready"?: ((event: CustomEvent<T>) => void) | undefined;
      }
    : unknown) &
  (E extends MapElement ? Handlers<MapElementEventMap> : unknown) &
  (E extends MarkerElement ? Handlers<MarkerElementEventMap> : unknown) &
  (E extends ImageOverlayElement ? Handlers<ImageElementEventMap> : unknown) &
  (E extends GridLayerElement ? Handlers<TileElementEventMap> : unknown) &
  (E extends ArcGISLayerElement ? Handlers<LoadingEventMap> : unknown) &
  (E extends FeatureGroupElement | GeoJSONElement
    ? Handlers<GroupOverlayEventMap>
    : E extends LayerElement
      ? Handlers<LayerOverlayEventMap>
      : unknown) &
  (E extends LayerElement
    ? (E extends InteractiveLayerElement<Layer, infer Hit>
        ? PointerHandlers<LayerHitEventMap<Hit>>
        : E extends FeatureGroupElement | GeoJSONElement
          ? PointerHandlers<LayerGroupEventMap>
          : {
              [K in keyof LayerElementEventMap as `on${K}`]?:
                | ((event: LayerElementEventMap[K]) => void)
                | undefined;
            }) & {
        [K in "onkeydown" | "onkeyup"]?: ((event: KeyboardEvent) => void) | undefined;
      }
    : unknown);

/** React's handlers, such as `onClick`. They never run on layers, whose events do not bubble. */
type ReactHandlers = Exclude<
  keyof DOMAttributes<HTMLElement>,
  "children" | "dangerouslySetInnerHTML"
>;

/**
 * The props of an element's tag: its options, the handlers of its events, and
 * what React gives every tag, such as `key`, `ref`, `style` and `children`.
 * Layers do not have React's own handlers, such as `onClick`, because they
 * never run; use `onclick`.
 *
 * @typeParam E - The element's class.
 */
export type LeafletElementProps<E extends HTMLElement> = ClassAttributes<E> &
  Omit<
    HTMLAttributes<E>,
    keyof LeafletElementOptions<E> | (E extends LayerElement ? ReactHandlers : never)
  > &
  LeafletElementOptions<E> &
  LeafletElementHandlers<E>;

/** The props of each tag. This module adds them to React's `JSX.IntrinsicElements`. */
export interface LeafletElements {
  /** The props of {@link MapElement}. */
  "leaflet-map": LeafletElementProps<MapElement>;
  /** The props of {@link PaneElement}. */
  "leaflet-pane": LeafletElementProps<PaneElement>;
  /** The props of {@link TileLayerElement}. */
  "leaflet-tile-layer": LeafletElementProps<TileLayerElement>;
  /** The props of {@link WMSTileLayerElement}. */
  "leaflet-wms-tile-layer": LeafletElementProps<WMSTileLayerElement>;
  /** The props of {@link WMSWorkerLayerElement}. */
  "leaflet-wms-worker-layer": LeafletElementProps<WMSWorkerLayerElement>;
  /** The props of `WMTSTileLayerElement` of `@mapez/leaflet-wc/wmts`. */
  "leaflet-wmts-tile-layer": LeafletElementProps<WMTSTileLayerElement>;
  /** The props of {@link WMTSWorkerLayerElement}. */
  "leaflet-wmts-worker-layer": LeafletElementProps<WMTSWorkerLayerElement>;
  /** The props of {@link ArcGISFeatureLayerElement}. */
  "leaflet-arcgis-feature-layer": LeafletElementProps<ArcGISFeatureLayerElement>;
  /** The props of {@link ArcGISImageLayerElement}. */
  "leaflet-arcgis-image-layer": LeafletElementProps<ArcGISImageLayerElement>;
  /** The props of {@link ArcGISMapLayerElement}. */
  "leaflet-arcgis-map-layer": LeafletElementProps<ArcGISMapLayerElement>;
  /** The props of {@link CanvasLayerElement}. */
  "leaflet-canvas-layer": LeafletElementProps<CanvasLayerElement>;
  /** The props of {@link ImageOverlayElement}. */
  "leaflet-image-overlay": LeafletElementProps<ImageOverlayElement>;
  /** The props of {@link VideoOverlayElement}. */
  "leaflet-video-overlay": LeafletElementProps<VideoOverlayElement>;
  /** The props of {@link SVGOverlayElement}. */
  "leaflet-svg-overlay": LeafletElementProps<SVGOverlayElement>;
  /** The props of {@link MarkerElement}. */
  "leaflet-marker": LeafletElementProps<MarkerElement>;
  /** The props of {@link IconElement}. */
  "leaflet-icon": LeafletElementProps<IconElement>;
  /** The props of {@link DefaultIconElement}. */
  "leaflet-default-icon": LeafletElementProps<DefaultIconElement>;
  /** The props of {@link DivIconElement}. */
  "leaflet-div-icon": LeafletElementProps<DivIconElement>;
  /** The props of {@link PolylineElement}. */
  "leaflet-polyline": LeafletElementProps<PolylineElement>;
  /** The props of {@link PolygonElement}. */
  "leaflet-polygon": LeafletElementProps<PolygonElement>;
  /** The props of {@link RectangleElement}. */
  "leaflet-rectangle": LeafletElementProps<RectangleElement>;
  /** The props of {@link CircleMarkerElement}. */
  "leaflet-circle-marker": LeafletElementProps<CircleMarkerElement>;
  /** The props of {@link CircleElement}. */
  "leaflet-circle": LeafletElementProps<CircleElement>;
  /** The props of {@link CanvasRendererElement}. */
  "leaflet-canvas-renderer": LeafletElementProps<CanvasRendererElement>;
  /** The props of {@link SVGRendererElement}. */
  "leaflet-svg-renderer": LeafletElementProps<SVGRendererElement>;
  /** The props of {@link LayerGroupElement}. */
  "leaflet-layer-group": LeafletElementProps<LayerGroupElement>;
  /** The props of {@link FeatureGroupElement}. */
  "leaflet-feature-group": LeafletElementProps<FeatureGroupElement>;
  /** The props of {@link GeoJSONElement}. */
  "leaflet-geojson": LeafletElementProps<GeoJSONElement>;
  /** The props of {@link CustomControlElement}. */
  "leaflet-control": LeafletElementProps<CustomControlElement>;
  /** The props of {@link ScaleControlElement}. */
  "leaflet-scale-control": LeafletElementProps<ScaleControlElement>;
  /** The props of {@link ZoomControlElement}. */
  "leaflet-zoom-control": LeafletElementProps<ZoomControlElement>;
  /** The props of {@link AttributionControlElement}. */
  "leaflet-attribution-control": LeafletElementProps<AttributionControlElement>;
  /** The props of {@link FullscreenControlElement}. */
  "leaflet-fullscreen-control": LeafletElementProps<FullscreenControlElement>;
  /** The props of {@link LayersControlElement}. */
  "leaflet-layers-control": LeafletElementProps<LayersControlElement>;
  /** The props of {@link PopupElement}. */
  "leaflet-popup": LeafletElementProps<PopupElement>;
  /** The props of {@link TooltipElement}. */
  "leaflet-tooltip": LeafletElementProps<TooltipElement>;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements extends LeafletElements {}
  }
}
