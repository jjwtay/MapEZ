import type { LatLng, Map as LeafletMap, Point } from "leaflet";

/** The events that a layer can take. */
export type InteractionType =
  | "click"
  | "dblclick"
  | "contextmenu"
  | "pointerdown"
  | "pointerup"
  | "pointerover"
  | "pointermove"
  | "pointerout";

/** Where an event is on the map. */
export interface InteractionPosition {
  /** The map. */
  readonly map: LeafletMap;
  /** Where the event is, in degrees. */
  readonly latlng: LatLng;
  /** Where the event is in the map's container, in pixels. */
  readonly containerPoint: Point;
  /** Where the event is in the map's layers, in pixels. */
  readonly layerPoint: Point;
  /** The browser's event. */
  readonly originalEvent: MouseEvent;
}

/** What a layer is told when it is asked for a hit. */
export interface HitTestContext extends InteractionPosition {
  /**
   * What the layer is asked for. For a hover, this is `pointermove`, also when the layer takes only
   * `pointerover` and `pointerout`.
   */
  readonly type: "click" | "dblclick" | "contextmenu" | "pointerdown" | "pointermove";
  /** Is aborted when the answer is not needed any more. Give it to `fetch`. */
  readonly signal: AbortSignal;
}

/** What a layer gives when it has nothing at a place. All else is a hit, also `0` and an empty list. */
export type NoHit = undefined | null | false;

/**
 * An event that a layer gets.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export interface InteractionEvent<Hit = unknown> extends InteractionPosition {
  /** The name of the event. */
  readonly type: InteractionType;
  /** What the layer's `hitTest` gave. */
  readonly hit: Hit;
  /**
   * Lets a `click`, `dblclick`, `contextmenu` or `pointerdown` go on to the layers below, and then
   * to Leaflet, as if this layer had no hit. Call it before the handler returns. It does nothing for
   * the other events.
   */
  passOn(): void;
}

/**
 * What to call for each event. A layer is asked only for the events that it has a handler for.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export type InteractionHandlers<Hit = unknown> = {
  readonly [Type in InteractionType]?: ((event: InteractionEvent<Hit>) => void) | undefined;
};

/** How long a layer whose `hitTest` gives a promise is waited for. */
export interface InteractionTimes {
  /**
   * After how many milliseconds a layer that has not answered loses its priority. A layer below it
   * that has a hit gets the event then. Without one, the slow layer can still get it.
   *
   * @defaultValue `500`
   */
  readonly yieldAfter?: number | undefined;
  /**
   * After how many milliseconds a layer that has not answered is taken to have no hit.
   *
   * @defaultValue `1000`
   */
  readonly giveUpAfter?: number | undefined;
}

/**
 * A layer that takes part in the events of a map.
 *
 * @typeParam Hit - What `hitTest` gives.
 */
export interface InteractiveLayer<Hit = unknown> extends InteractionTimes {
  /**
   * The element that the layer draws on, or a function that gives the current one. Its place on the
   * page decides which layers are above it. Without one, or while it is not in the map, the layer is
   * left out.
   */
  readonly element: Element | (() => Element | null | undefined);
  /**
   * Says what the layer has at a place. It is asked only when no layer above has a hit at once.
   *
   * For `click` and `contextmenu` it can give a promise, such as to ask a server. For the other
   * events there is no time to wait, so a promise is taken for no hit, and reported as an error.
   *
   * For a hover, give the same value for the same thing: the layer gets `pointerout` and
   * `pointerover` when it changes.
   *
   * @param point - The place in the map's container, in pixels.
   * @param context - The place in degrees, what the layer is asked for, and the signal.
   * @returns The hit, or `undefined`, `null` or `false` for none.
   */
  readonly hitTest: (
    point: Point,
    context: HitTestContext,
  ) => Hit | NoHit | PromiseLike<Hit | NoHit>;
  /**
   * Says at once whether the layer has drawn something at a place. Where it has not, `hitTest` is not
   * called, so that no layer waits for a server. Where it has, the pointer is a hand if the layer
   * takes `click`. It is called each time the pointer moves, so it has to be fast.
   *
   * @param point - The place in the map's container, in pixels.
   * @param position - The place in degrees, and the browser's event.
   * @returns Whether it has, or `undefined` when it cannot tell. Then `hitTest` is called, and there is no hand.
   */
  readonly isDrawnAt?:
    | ((point: Point, position: InteractionPosition) => boolean | undefined)
    | undefined;
  /** What to call for each event. */
  readonly on: InteractionHandlers<Hit>;
  /**
   * Whether every event goes on, as if each handler called `passOn`. So each layer with a hit is told,
   * down to one that keeps the event. The layers below do not wait for this one, which can be told
   * after them.
   *
   * @defaultValue `false`
   */
  readonly passesOn?: boolean | undefined;
}

/** The options of a map's {@link Interactions}. */
export interface InteractionOptions extends InteractionTimes {
  /**
   * Called with `true` when an event waits for a layer, such as to show a spinner, and with `false`
   * when it does not any more.
   */
  readonly onWaiting?: ((waiting: boolean) => void) | undefined;
  /**
   * Called with an error of a layer's `hitTest` or of a handler.
   *
   * @defaultValue `console.error`
   */
  readonly onError?: ((error: unknown) => void) | undefined;
}

/** A layer's place in the {@link Interactions} of a map. */
export interface InteractionRegistration {
  /** Takes the layer out. An event that waits for it goes on without it. */
  remove(): void;
}

/** The layers of a map that take part in its events. Get it with {@link interactionsOf}. */
export interface Interactions {
  /** Whether an event waits for a layer. */
  readonly waiting: boolean;
  /**
   * Adds a layer.
   *
   * @typeParam Hit - What the layer's `hitTest` gives.
   * @param layer - The layer.
   * @returns What removes it again.
   */
  add<Hit>(layer: InteractiveLayer<Hit>): InteractionRegistration;
  /**
   * Changes options, and keeps those that are not given.
   *
   * @param options - The options to change.
   */
  setOptions(options: InteractionOptions): void;
}
