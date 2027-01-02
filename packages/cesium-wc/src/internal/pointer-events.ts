import type { InteractionType } from "@mapez/interactions";
import type { PlaceOnGlobe } from "./interactions/types.js";

/**
 * A pointer event of a map: that of the browser, with where it is on the globe.
 *
 * It is without the place when it is on something else in the map, such as a button.
 */
export type MapPointerEvent = PointerEvent & PlaceOnGlobe;

/** The events of a map that differ from those of other elements. */
export type MapElementEventMap = Readonly<Record<InteractionType, MapPointerEvent>>;

/**
 * A pointer event of a layer, with what was hit and where that is on the globe.
 *
 * It does not bubble from the element. `stopPropagation()` keeps the original event from the map, and
 * `preventDefault()` prevents its default action.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export type LayerHitEvent<Hit = unknown> = MapPointerEvent & {
  /** What the layer's `hitTest` gave. */
  readonly hit: Hit;
  /** The browser's event on the globe. */
  readonly originalEvent: MouseEvent;
  /**
   * Lets a `click`, `dblclick`, `contextmenu` or `pointerdown` go on to the layers below and to the
   * map. Call it before the listener returns.
   */
  passOn(): void;
};

/**
 * The events of layers, which differ from those of other elements.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export type LayerHitEventMap<Hit = unknown> = Readonly<Record<InteractionType, LayerHitEvent<Hit>>>;
