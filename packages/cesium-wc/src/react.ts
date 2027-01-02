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
import type { ClassAttributes, DOMAttributes, HTMLAttributes } from "react";
import type { CesiumElement } from "./elements/cesium-element.js";
import type { ImageryLayerElement } from "./elements/imagery-layer-element.js";
import type { MapElement } from "./elements/map-element.js";
import type { TileLayerElement } from "./elements/tile-layer-element.js";

/**
 * The options of an element, by property name.
 *
 * @typeParam E - The element's class.
 */
export type CesiumElementOptions<E extends HTMLElement> = Partial<
  Pick<E, Exclude<Extract<keyof E, string>, keyof HTMLElement | keyof CesiumElement<object>>>
>;

/**
 * The handlers of an element's own events: `on` and the event's exact name.
 *
 * @typeParam E - The element's class.
 */
export type CesiumElementHandlers<E extends HTMLElement> =
  E extends CesiumElement<infer T>
    ? {
        /** Called with each object of CesiumJS that the element creates, as `event.detail`. */
        "oncesium-ready"?: ((event: CustomEvent<T>) => void) | undefined;
      }
    : unknown;

/** React's handlers, such as `onClick`. They never run on layers, which are not drawn on the page. */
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
    keyof CesiumElementOptions<E> | (E extends ImageryLayerElement ? ReactHandlers : never)
  > &
  CesiumElementOptions<E> &
  CesiumElementHandlers<E>;

/** The props of each tag. This module adds them to React's `JSX.IntrinsicElements`. */
export interface CesiumElements {
  /** The props of {@link MapElement}. */
  "cesium-map": CesiumElementProps<MapElement>;
  /** The props of {@link TileLayerElement}. */
  "cesium-tile-layer": CesiumElementProps<TileLayerElement>;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements extends CesiumElements {}
  }
}
