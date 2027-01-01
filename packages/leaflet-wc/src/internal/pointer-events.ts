import { copyEvent } from "@mapez/interactions";
import { DomEvent, Evented, type LatLng, type Point } from "leaflet";

/** What Leaflet adds to the pointer events of a layer. */
export interface LayerPointerEventProps {
  /** Where the event is on the map. For a marker, the marker's position. */
  readonly latlng: LatLng;
  /** Where the event is in the map's container, in pixels. */
  readonly containerPoint: Point;
  /** Where the event is in the map's layers, in pixels. */
  readonly layerPoint: Point;
  /** The browser's event on the drawn layer. */
  readonly originalEvent: Event;
}

/**
 * A pointer event of a layer element: a DOM event with where it is on the map.
 *
 * It does not bubble from the element. `stopPropagation()` keeps the original
 * event from the map, and `preventDefault()` prevents its default action.
 */
export type LayerPointerEvent = PointerEvent & LayerPointerEventProps;

/** The events of layer elements that differ from those of other elements. */
export type LayerElementEventMap = Readonly<
  Record<
    | "click"
    | "dblclick"
    | "contextmenu"
    | "pointerdown"
    | "pointerup"
    | "pointermove"
    | "pointerover"
    | "pointerout",
    LayerPointerEvent
  >
>;

/**
 * A pointer event of a layer that says what is where, with what was hit.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export type LayerHitEvent<Hit = unknown> = LayerPointerEvent & {
  /** What the layer's `hitTest` gave. */
  readonly hit: Hit;
  /**
   * Lets a `click`, `dblclick`, `contextmenu` or `pointerdown` go on to the layers below and to the
   * map. Call it before the listener returns.
   */
  passOn(): void;
};

/**
 * The events of layers that say what is where, which differ from those of other elements.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export type LayerHitEventMap<Hit = unknown> = Readonly<
  Record<keyof LayerElementEventMap, LayerHitEvent<Hit>>
>;

/** Whether `bubblingPointerEvents: false` keeps the event from the map, for each event an element gets. */
const KEPT_FROM_MAP: ReadonlyMap<string, boolean> = new Map([
  ["click", true],
  ["dblclick", true],
  ["contextmenu", true],
  ["pointerover", true],
  ["pointerout", true],
  ["pointerdown", false],
  ["pointerup", false],
  ["pointermove", false],
  ["keydown", false],
  ["keyup", false],
]);

interface Registration {
  readonly listener: EventListenerOrEventListenerObject;
  readonly capture: boolean;
}

const isCapture = (options: boolean | EventListenerOptions | undefined): boolean =>
  typeof options === "object" ? options.capture === true : options === true;

/** Knows which events an element has listeners for, which the DOM does not tell. */
export class ListenerRegistry {
  readonly #types = new Map<string, Set<Registration>>();

  /**
   * Records a listener, as `addEventListener` adds it.
   *
   * @returns A function that forgets the listener, or `undefined` when it is
   * not added: it is there already, or its signal is aborted.
   */
  add(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): (() => void) | undefined {
    const signal = typeof options === "object" ? options.signal : undefined;
    const registrations = this.#types.get(type) ?? new Set<Registration>();
    const capture = isCapture(options);
    if (signal?.aborted || find(registrations, listener, capture)) {
      return undefined;
    }
    const registration = { listener, capture };
    this.#types.set(type, registrations.add(registration));
    const forget = (): void => {
      registrations.delete(registration);
    };
    signal?.addEventListener("abort", forget, { once: true });
    return forget;
  }

  /** Forgets a listener, as `removeEventListener` removes it. */
  remove(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void {
    const registrations = this.#types.get(type);
    const registration = registrations && find(registrations, listener, isCapture(options));
    if (registration) {
      registrations.delete(registration);
    }
  }

  /** Whether there is a listener for an event. */
  has(type: string): boolean {
    return (this.#types.get(type)?.size ?? 0) > 0;
  }
}

function find(
  registrations: ReadonlySet<Registration>,
  listener: EventListenerOrEventListenerObject,
  capture: boolean,
): Registration | undefined {
  return [...registrations].find(
    (registration) => registration.listener === listener && registration.capture === capture,
  );
}

/** Keeps an event from the map, both in Leaflet and in the DOM. */
function stop(originalEvent: Event): void {
  DomEvent.stopPropagation({ originalEvent });
  originalEvent.stopPropagation();
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** Whether the layer an event is from has `bubblingPointerEvents: false`. */
function keepsEvents(layer: unknown): boolean {
  const options = isObject(layer) && "options" in layer ? layer.options : undefined;
  return (
    isObject(options) &&
    "bubblingPointerEvents" in options &&
    options.bubblingPointerEvents === false
  );
}

/**
 * Dispatches a layer's events on its element. As an event parent of the layer
 * it makes the layer listen to exactly what the element does. That matters
 * because Leaflet passes an event on to the map when a layer does not listen.
 */
export class ElementEvents extends Evented {
  readonly #element: HTMLElement;
  readonly #listeners: ListenerRegistry;

  constructor(element: HTMLElement, listeners: ListenerRegistry) {
    super();
    this.#element = element;
    this.#listeners = listeners;
  }

  override listens(type: string): boolean {
    return (
      KEPT_FROM_MAP.has(type) &&
      (this.#listeners.has(type) || typeof Reflect.get(this.#element, `on${type}`) === "function")
    );
  }

  override fire(type: string, data: object = {}): this {
    if (!this.listens(type)) {
      return this;
    }
    const original =
      "originalEvent" in data && data.originalEvent instanceof Event
        ? data.originalEvent
        : undefined;
    const event = original
      ? copyEvent(type, original, { bubbles: false, composed: false })
      : new MouseEvent(type, { cancelable: true });
    const isHit = "hit" in data;
    const names = ["latlng", "containerPoint", "layerPoint", "originalEvent"];
    for (const name of isHit ? [...names, "hit", "passOn"] : names) {
      Object.defineProperty(event, name, { value: Reflect.get(data, name), enumerable: true });
    }
    if (original) {
      for (const name of ["stopPropagation", "stopImmediatePropagation"] as const) {
        Object.defineProperty(event, name, {
          value: () => {
            stop(original);
            Event.prototype[name].call(event);
          },
        });
      }
    }
    this.#element.dispatchEvent(event);
    if (original && event.defaultPrevented) {
      original.preventDefault();
    }
    const source = "sourceTarget" in data ? data.sourceTarget : undefined;
    if (original && !isHit && KEPT_FROM_MAP.get(type) && keepsEvents(source)) {
      // Leaflet does not tell its map; this keeps it from <leaflet-map> too. For a hit, the registry
      // of the map does that, unless the event is passed on.
      original.stopPropagation();
    }
    return this;
  }
}
