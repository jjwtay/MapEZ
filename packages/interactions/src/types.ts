import type { ContainerPoint } from "@mapez/mapi";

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

/** Where an event is. A map library adds more, such as the place in degrees. */
export interface EventPosition {
  /** Where the event is in the map's container, in pixels. */
  readonly containerPoint: ContainerPoint;
  /** The browser's event. */
  readonly originalEvent: MouseEvent;
}

/**
 * What a layer is told when it is asked for a hit, together with where the event is.
 *
 * @typeParam At - Where an event is, in the map library.
 */
export type HitTestContext<At extends EventPosition = EventPosition> = At & {
  /**
   * What the layer is asked for. For a hover, this is `pointermove`, also when the layer takes only
   * `pointerover` and `pointerout`.
   */
  readonly type: "click" | "dblclick" | "contextmenu" | "pointerdown" | "pointermove";
  /** Is aborted when the answer is not needed any more. Give it to `fetch`. */
  readonly signal: AbortSignal;
};

/** What a layer gives when it has nothing at a place. All else is a hit, also `0` and an empty list. */
export type NoHit = undefined | null | false;

/**
 * An event that a layer gets, with where it is.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 * @typeParam At - Where an event is, in the map library.
 */
export type InteractionEvent<Hit = unknown, At extends EventPosition = EventPosition> = At & {
  /** The name of the event. */
  readonly type: InteractionType;
  /** What the layer's `hitTest` gave. */
  readonly hit: Hit;
  /**
   * Lets a `click`, `dblclick`, `contextmenu` or `pointerdown` go on to the layers below, and then
   * to the map library, as if this layer had no hit. Call it before the handler returns. It does
   * nothing for the other events.
   */
  passOn(): void;
};

/**
 * What to call for each event. A layer is asked only for the events that it has a handler for.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 * @typeParam At - Where an event is, in the map library.
 */
export type InteractionHandlers<Hit = unknown, At extends EventPosition = EventPosition> = {
  readonly [Type in InteractionType]?: ((event: InteractionEvent<Hit, At>) => void) | undefined;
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

/** A layer that draws on an element of its own, whose place on the page says what is above it. */
export interface DrawnOnPage {
  /**
   * The element that the layer draws on, or a function that gives the current one. Its place on the
   * page decides which layers are above it. Without one, or while it is not in the map, the layer is
   * left out.
   */
  readonly element: Element | (() => Element | null | undefined);
}

/**
 * A layer that takes part in the events of a map.
 *
 * @typeParam Hit - What `hitTest` gives.
 * @typeParam At - Where an event is, in the map library.
 */
export interface InteractiveLayer<
  Hit = unknown,
  At extends EventPosition = EventPosition,
> extends InteractionTimes {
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
   * @param context - Where the event is, what the layer is asked for, and the signal.
   * @returns The hit, or `undefined`, `null` or `false` for none.
   */
  readonly hitTest: (
    point: At["containerPoint"],
    context: HitTestContext<At>,
  ) => Hit | NoHit | PromiseLike<Hit | NoHit>;
  /**
   * Says at once whether the layer has drawn something at a place. Where it has not, `hitTest` is not
   * called, so that no layer waits for a server. Where it has, the pointer is a hand if the layer
   * takes `click`. It is called each time the pointer moves, so it has to be fast.
   *
   * @param point - The place in the map's container, in pixels.
   * @param position - Where the event is, and the browser's event.
   * @returns Whether it has, or `undefined` when it cannot tell. Then `hitTest` is called, and there is no hand.
   */
  readonly isDrawnAt?:
    | ((point: At["containerPoint"], position: At) => boolean | undefined)
    | undefined;
  /** What to call for each event. */
  readonly on: InteractionHandlers<Hit, At>;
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

/**
 * The layers of a map that take part in its events. Get it with {@link interactionsFor}.
 *
 * @typeParam At - Where an event is, in the map library.
 * @typeParam Place - What a layer needs to have a place among the others.
 */
export interface Interactions<
  At extends EventPosition = EventPosition,
  Place extends object = DrawnOnPage,
> {
  /** Whether an event waits for a layer. */
  readonly waiting: boolean;
  /**
   * Adds a layer.
   *
   * @typeParam Hit - What the layer's `hitTest` gives.
   * @param layer - The layer.
   * @returns What removes it again.
   */
  add<Hit>(layer: InteractiveLayer<Hit, At> & Place): InteractionRegistration;
  /**
   * Changes options, and keeps those that are not given.
   *
   * @param options - The options to change.
   */
  setOptions(options: InteractionOptions): void;
}

/**
 * What a map library says of a map, for {@link interactionsFor}.
 *
 * @typeParam At - Where an event is, in the map library.
 * @typeParam Place - What a layer needs to have a place among the others, such as an element.
 */
export interface MapAdapter<At extends EventPosition, Place extends object = DrawnOnPage> {
  /**
   * The element with the map. Events are looked at here before they come to what is inside. So the
   * library has to listen to an element inside, or to this one without `capture`.
   */
  readonly container: HTMLElement;
  /**
   * Says where an event is.
   *
   * @param event - The browser's event.
   * @returns The place on the map, with the event.
   */
  positionOf(event: MouseEvent): At;
  /**
   * Sorts layers as the map shows them. {@link fromTop} does it for elements on the page.
   *
   * @typeParam T - What is sorted.
   * @param items - What to sort.
   * @param placeOf - Gives the place of each, which is a layer or comes from `ownAt`.
   * @param event - The browser's event, for layers that are only on a part of the map.
   * @returns The items from top to bottom, without those that are not on the map, or not there.
   */
  fromTop<T>(items: readonly T[], placeOf: (item: T) => Place, event: MouseEvent): T[];
  /**
   * Says whether a place is still where the event was. While an event waited for a server, the map
   * can have moved. The library does not get it then.
   *
   * @param position - What `positionOf` gave for the event.
   * @returns Whether it is.
   */
  isStillAt(position: At): boolean;
  /**
   * Says whether the map can tell where an event is. While it cannot, all events are for the library.
   *
   * @defaultValue It always can.
   * @returns Whether it can.
   */
  isReady?(): boolean;
  /**
   * Says whether an element in the container is above all layers, such as a button.
   *
   * @defaultValue None is.
   * @param target - The element that an event is on.
   * @returns Whether it is.
   */
  isAboveLayers?(target: Element): boolean;
  /**
   * Finds what the library itself has drawn where an event is, such as a marker. Layers below it do
   * not get the event.
   *
   * @defaultValue There is nothing.
   * @param event - The browser's event.
   * @param type - Only count what somebody listens to for this event. Otherwise, count all that can
   * be clicked.
   * @returns Its place, or `undefined` when there is nothing.
   */
  ownAt?(event: MouseEvent, type?: InteractionType): Place | undefined;
  /**
   * Says whether a `click` or a `contextmenu` is only the end of a drag. Some systems send a
   * `contextmenu` when the right button goes up.
   *
   * @defaultValue It is when the pointer has moved.
   * @param event - The click, or the `contextmenu`.
   * @param hasMoved - Whether the pointer has moved by 3 pixels or more since that button went down.
   * @returns Whether it is.
   */
  endsDrag?(event: MouseEvent, hasMoved: boolean): boolean;
  /**
   * Says whether the library has to get an event also when a layer has it, such as to know where the
   * pointer is. It comes to what the event is on, and not to the elements around that.
   *
   * @defaultValue It gets none of them.
   * @param event - The browser's event.
   * @returns Whether it has to.
   */
  needs?(event: Event): boolean;
  /**
   * Whether the library makes a double click of two taps itself, in browsers that do not.
   *
   * @defaultValue `false`
   */
  readonly makesDoubleClicks?: boolean;
  /**
   * Calls a function when the map is removed.
   *
   * @defaultValue It is not known. Once `isReady` gives `false`, nothing happens any more.
   * @param listener - The function.
   * @returns What to call when that is not needed any more.
   */
  onRemove?(listener: () => void): () => void;
}
