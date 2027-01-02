/**
 * Types for using the elements as tags in React 19. Importing this module
 * anywhere in a project adds them to React's JSX; it has no code to run.
 *
 * @example
 * ```ts
 * import "@mapez/cesium-wc/define";
 * import "@mapez/cesium-wc/react";
 * ```
 *
 * @packageDocumentation
 * @module @mapez/cesium-wc/react
 */
import type { LoginNeeded } from "@mapez/arcgis-client";
import type { ClassAttributes, DOMAttributes, HTMLAttributes } from "react";
import type { ArcGISFeatureLayerElement } from "./elements/arcgis-feature-layer-element.js";
import type { ArcGISImageLayerElement } from "./elements/arcgis-image-layer-element.js";
import type { ArcGISMapLayerElement } from "./elements/arcgis-map-layer-element.js";
import type { CesiumElement } from "./elements/cesium-element.js";
import type { LayerElement } from "./elements/layer-element.js";
import type { MapElement } from "./elements/map-element.js";
import type { MarkerElement } from "./elements/marker-element.js";
import type { PopupElement } from "./elements/popup-element.js";
import type { TileLayerElement } from "./elements/tile-layer-element.js";
import type { WMSTileLayerElement } from "./elements/wms-tile-layer-element.js";
import type { WMTSTileLayerElement } from "./elements/wmts-tile-layer-element.js";
import type { LayerHitEventMap, MapElementEventMap } from "./internal/pointer-events.js";

/**
 * The options of an element, by property name.
 *
 * @typeParam E - The element's class.
 */
export type CesiumElementOptions<E extends HTMLElement> = Partial<
  Pick<
    E,
    Exclude<
      Extract<keyof E, string>,
      | keyof HTMLElement
      | keyof CesiumElement<object>
      | "featuresAt"
      | "valueAt"
      | "refresh"
      | "loginNeeded"
    >
  >
>;

/** The handlers of pointer events, which can take an event of a narrower type, as React's do. */
type PointerHandlers<Events extends MapElementEventMap> = {
  [K in keyof MapElementEventMap as `on${K}`]?:
    | { bivarianceHack(event: Events[K]): void }["bivarianceHack"]
    | undefined;
};

/**
 * The handlers of an element's own events: `on` and the event's exact name.
 *
 * @typeParam E - The element's class.
 */
export type CesiumElementHandlers<E extends HTMLElement> = (E extends Record<"cesium", infer T>
  ? {
      /** Called with each object of CesiumJS that the element creates, as `event.detail`. */
      "oncesium-ready"?: ((event: CustomEvent<NonNullable<T>>) => void) | undefined;
      /** Called when a popup has opened: this one, or one inside this element. */
      onpopupopen?: ((event: Event) => void) | undefined;
      /** Called when a popup has closed: this one, or one inside this element. */
      onpopupclose?: ((event: Event) => void) | undefined;
    }
  : unknown) &
  (E extends
    | MapElement
    | ArcGISFeatureLayerElement
    | ArcGISMapLayerElement
    | ArcGISImageLayerElement
    ? {
        /** Called when the server of this layer, or of one inside this element, wants a login. */
        "oncesium-login-needed"?: ((event: CustomEvent<LoginNeeded>) => void) | undefined;
      }
    : unknown) &
  (E extends MapElement ? PointerHandlers<MapElementEventMap> : unknown) &
  (E extends LayerElement<object, infer Hit> ? PointerHandlers<LayerHitEventMap<Hit>> : unknown);

/** React's handlers, such as `onClick`. They never run on layers, whose events do not bubble. */
type ReactHandlers = Exclude<
  keyof DOMAttributes<HTMLElement>,
  "children" | "dangerouslySetInnerHTML"
>;

/**
 * The props of an element's tag: its options, the handlers of its events, and
 * what React gives every tag, such as `key`, `ref`, `style` and `children`.
 *
 * @typeParam E - The element's class.
 */
export type CesiumElementProps<E extends HTMLElement> = ClassAttributes<E> &
  Omit<
    HTMLAttributes<E>,
    keyof CesiumElementOptions<E> | (E extends LayerElement ? ReactHandlers : never)
  > &
  CesiumElementOptions<E> &
  CesiumElementHandlers<E>;

/** The props of each tag. This module adds them to React's `JSX.IntrinsicElements`. */
export interface CesiumElements {
  /** The props of {@link ArcGISFeatureLayerElement}. */
  "cesium-arcgis-feature-layer": CesiumElementProps<ArcGISFeatureLayerElement>;
  /** The props of {@link ArcGISImageLayerElement}. */
  "cesium-arcgis-image-layer": CesiumElementProps<ArcGISImageLayerElement>;
  /** The props of {@link ArcGISMapLayerElement}. */
  "cesium-arcgis-map-layer": CesiumElementProps<ArcGISMapLayerElement>;
  /** The props of {@link MapElement}. */
  "cesium-map": CesiumElementProps<MapElement>;
  /** The props of {@link MarkerElement}. */
  "cesium-marker": CesiumElementProps<MarkerElement>;
  /** The props of {@link PopupElement}. */
  "cesium-popup": CesiumElementProps<PopupElement>;
  /** The props of {@link TileLayerElement}. */
  "cesium-tile-layer": CesiumElementProps<TileLayerElement>;
  /** The props of {@link WMSTileLayerElement}. */
  "cesium-wms-tile-layer": CesiumElementProps<WMSTileLayerElement>;
  /** The props of `WMTSTileLayerElement` of `@mapez/cesium-wc/wmts`. */
  "cesium-wmts-tile-layer": CesiumElementProps<WMTSTileLayerElement>;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements extends CesiumElements {}
  }
}
