import { dispatchOn } from "@mapez/interactions";
import { DomEvent, Evented, FeatureGroup, type LatLng, type Layer, type Point } from "leaflet";
import { memberOf } from "./member-of.js";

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

/**
 * A pointer event of `<leaflet-map>`: the browser's own event, with where it is on the map.
 *
 * One that is not on the map has no place, such as a click on a control, or the one at the end of a
 * drag. Neither has one of a layer that keeps its events from the map.
 */
export type MapPointerEvent = PointerEvent &
  Partial<Pick<LayerPointerEventProps, "latlng" | "containerPoint" | "layerPoint">>;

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

/** A pointer event of a group, on one of the layers in it. */
export type LayerGroupEvent = LayerPointerEvent & {
  /**
   * The layer in the group that the event is on, or the group in it that has that layer. A layer of
   * GeoJSON has its `feature`.
   */
  readonly layer: Layer;
  /** What was hit, when the layer is one that says what is where, such as of a map server. */
  readonly hit?: unknown;
};

/** The events of groups that differ from those of other elements. */
export type LayerGroupEventMap = Readonly<Record<keyof LayerElementEventMap, LayerGroupEvent>>;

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

/** What Leaflet adds to an event of the browser. */
const PLACE = ["latlng", "containerPoint", "layerPoint"] as const;

/**
 * Adds where they are to the pointer events that `<leaflet-map>` gets from the browser. As an event
 * parent of the map, it makes the map listen to what the element does.
 */
export class MapEvents extends Evented {
  readonly #hasListener: (type: string) => boolean;

  constructor(hasListener: (type: string) => boolean) {
    super();
    this.#hasListener = hasListener;
  }

  override listens(type: string): boolean {
    return KEPT_FROM_MAP.has(type) && this.#hasListener(type);
  }

  override fire(_type: string, data: object = {}): this {
    if ("latlng" in data && "originalEvent" in data && data.originalEvent instanceof Event) {
      for (const name of PLACE) {
        Object.defineProperty(data.originalEvent, name, {
          value: Reflect.get(data, name),
          configurable: true,
          enumerable: true,
        });
      }
    }
    return this;
  }
}

/**
 * Dispatches a layer's events on its element. As an event parent of the layer
 * it makes the layer listen to exactly what the element does. That matters
 * because Leaflet passes an event on to the map when a layer does not listen.
 *
 * The group of the layer gets the event after the element, unless a listener
 * of the element stops it.
 */
export class ElementEvents extends Evented {
  readonly #element: HTMLElement;
  readonly #hasListener: (type: string) => boolean;
  /** The group that the layer is in, which gets its events too. */
  group: FeatureGroup | undefined;

  constructor(element: HTMLElement, hasListener: (type: string) => boolean) {
    super();
    this.#element = element;
    this.#hasListener = hasListener;
  }

  override listens(type: string): boolean {
    return this.#isHeard(type) || (this.group?.listens(type, true) ?? false);
  }

  override fire(type: string, data: object = {}): this {
    const isStopped = this.#isHeard(type) && this.#dispatch(type, data);
    const { group } = this;
    if (group && !isStopped) {
      if (type === "click" && "hit" in data) {
        // Leaflet closes an open popup at a click on its layer. Here that can be on something else.
        group.closePopup();
      }
      group.fire(type, data, true);
    }
    return this;
  }

  #isHeard(type: string): boolean {
    return KEPT_FROM_MAP.has(type) && this.#hasListener(type);
  }

  /** Dispatches an event on the element, and says whether a listener stopped it. */
  #dispatch(type: string, data: object): boolean {
    let isStopped = false;
    const original =
      "originalEvent" in data && data.originalEvent instanceof Event
        ? data.originalEvent
        : undefined;
    const isHit = "hit" in data;
    const names = [...PLACE, "originalEvent"];
    // A group says which of its layers the event is on.
    const group = "target" in data && data.target instanceof FeatureGroup ? data.target : undefined;
    const layer = "propagatedFrom" in data ? data.propagatedFrom : undefined;
    dispatchOn(
      this.#element,
      type,
      original,
      {
        ...Object.fromEntries(
          (isHit ? [...names, "hit", "passOn"] : names).map((name) => [
            name,
            Reflect.get(data, name),
          ]),
        ),
        ...(group && { layer: memberOf(group, layer) }),
      },
      () => {
        isStopped = true;
        if (original) {
          stop(original);
        }
      },
    );
    const source = "sourceTarget" in data ? data.sourceTarget : undefined;
    if (original && !isHit && KEPT_FROM_MAP.get(type) && keepsEvents(source)) {
      // Leaflet does not tell its map; this keeps it from <leaflet-map> too. For a hit, the registry
      // of the map does that, unless the event is passed on.
      original.stopPropagation();
    }
    return isStopped;
  }
}
