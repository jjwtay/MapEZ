import {
  DivOverlay,
  type Evented,
  FeatureGroup,
  type GridLayerEventMap,
  type ImageOverlayEventMap,
  type Layer,
  type LayerEventMap,
  type LeafletEvent,
  type MapEventMap,
  type MarkerEventMap,
  type TileLayerEventMap,
} from "leaflet";
import { memberOf } from "./member-of.js";
import type { LayerElementEventMap, MapPointerEvent } from "./pointer-events.js";

/**
 * An event of Leaflet on an element: a DOM event that has the data of Leaflet's
 * own, such as the `popup` of a `popupopen`. It does not bubble, and its
 * `target` is the element.
 *
 * @typeParam E - Leaflet's event.
 */
export type LeafletElementEvent<E> = Event & Readonly<Omit<E, keyof LeafletEvent>>;

/** Some events of Leaflet, as an element has them. */
type Told<Events, K extends keyof Events> = {
  readonly [Name in K]: LeafletElementEvent<Events[Name]>;
};

/** The events of a map that its element has. Those of the pointer are the browser's own. */
export const MAP_EVENTS = [
  "movestart",
  "move",
  "moveend",
  "zoomstart",
  "zoom",
  "zoomend",
  "dragstart",
  "drag",
  "dragend",
  "resize",
  "popupopen",
  "popupclose",
  "tooltipopen",
  "tooltipclose",
  "layeradd",
  "layerremove",
  "baselayerchange",
  "overlayadd",
  "overlayremove",
  "locationfound",
  "locationerror",
  "boxzoomstart",
  "boxzoomend",
  "enterfullscreen",
  "exitfullscreen",
] as const satisfies readonly (keyof MapEventMap)[];

/** The events of a marker that its element has. */
export const MARKER_EVENTS = [
  "dragstart",
  "drag",
  "dragend",
  "movestart",
  "move",
  "moveend",
] as const satisfies readonly (keyof MarkerEventMap)[];

/** The events of a layer that loads something. */
export const LOADING_EVENTS = [
  "loading",
  "load",
] as const satisfies readonly (keyof GridLayerEventMap)[];

/** The events of a grid or tile layer that its element has. */
export const TILE_EVENTS = [
  ...LOADING_EVENTS,
  "tileloadstart",
  "tileload",
  "tileerror",
  "tileunload",
  "tileabort",
] as const satisfies readonly (keyof TileLayerEventMap)[];

/** The events of an image that its element has. */
export const IMAGE_EVENTS = [
  "load",
  "error",
] as const satisfies readonly (keyof ImageOverlayEventMap)[];

/** The events of the popup and the tooltip of a layer, which all layer elements have. */
export const OVERLAY_EVENTS = ["popupopen", "popupclose", "tooltipopen", "tooltipclose"] as const;

/** The events of the popup and the tooltip of a layer element. */
export type LayerOverlayEventMap = Told<LayerEventMap, (typeof OVERLAY_EVENTS)[number]>;

/** The same of a group, with the layer in it that the popup or the tooltip is on. */
export type GroupOverlayEventMap = {
  readonly [Name in keyof LayerOverlayEventMap]: LayerOverlayEventMap[Name] & {
    /** The layer in the group. A layer of GeoJSON has its `feature`. */
    readonly layer: Layer;
  };
};

/** The events of `<leaflet-map>` that have more than the browser's. */
export type MapElementEventMap = Told<MapEventMap, (typeof MAP_EVENTS)[number]> &
  Readonly<Record<keyof LayerElementEventMap, MapPointerEvent>>;

/** The events of `<leaflet-marker>`, beside those of all layers. */
export type MarkerElementEventMap = Told<MarkerEventMap, (typeof MARKER_EVENTS)[number]>;

/** The events of layers that load something, beside those of all layers. */
export type LoadingEventMap = Told<GridLayerEventMap, (typeof LOADING_EVENTS)[number]>;

/** The events of grid and tile layers, beside those of all layers. */
export type TileElementEventMap = Told<TileLayerEventMap, (typeof TILE_EVENTS)[number]>;

/** The events of image and video overlays, beside those of all layers. */
export type ImageElementEventMap = Told<ImageOverlayEventMap, (typeof IMAGE_EVENTS)[number]>;

/** What an event of Leaflet has for its own objects, where the target of this one is the element. */
const OF_LEAFLET: ReadonlySet<string> = new Set(["sourceTarget", "propagatedFrom"]);

/** What can stay open when an object is replaced, by the event of closing it. */
const OPENS: ReadonlyMap<string, string> = new Map([
  ["popupclose", "popupopen"],
  ["tooltipclose", "tooltipopen"],
]);

const isOfOverlay = ({ type }: Message): boolean =>
  OVERLAY_EVENTS.some((overlayType) => overlayType === type);

/** An event for an element. */
interface Message {
  readonly element: HTMLElement;
  readonly type: string;
  readonly data: Readonly<Record<string, unknown>>;
}

function send({ element, type, data }: Message): void {
  const event = new Event(type);
  for (const [name, value] of Object.entries(data)) {
    // Each event has a type and a target. For an image, Leaflet's has those of the browser's too.
    if (!(name in event)) {
      Object.defineProperty(event, name, { value, enumerable: true });
    }
  }
  element.dispatchEvent(event);
}

const owners = new WeakMap<object, HTMLElement>();

/**
 * Says which element a popup or tooltip is of, which stays the same when that replaces it.
 *
 * @param overlay - The popup or tooltip.
 * @param element - The element.
 */
export function ownOverlay(overlay: DivOverlay, element: HTMLElement): void {
  owners.set(overlay, element);
}

/** The popup or tooltip that an event is of: its element, if it has one. */
function overlayOf({ data }: Message): unknown {
  const overlay = data["popup"] ?? data["tooltip"];
  return (overlay instanceof DivOverlay && owners.get(overlay)) || overlay;
}

/** Leaves out what has closed and opened again. For the page, it has stayed open. */
function withoutReopened(messages: readonly Message[]): readonly Message[] {
  const left: Message[] = [];
  for (const message of messages) {
    const closing = left.findIndex(
      (before) =>
        before.element === message.element &&
        OPENS.get(before.type) === message.type &&
        overlayOf(before) === overlayOf(message),
    );
    if (closing === -1) {
      left.push(message);
    } else {
      left.splice(closing, 1);
    }
  }
  return left;
}

/** The events that wait until a layer is added or an object is removed or replaced. */
let waiting: Message[] = [];
let changes = 0;
let replacements = 0;

function sendWaiting(): void {
  if (changes > 0) {
    return;
  }
  const messages = waiting;
  const isReplacing = replacements > 0;
  waiting = isReplacing ? messages.filter(isOfOverlay) : [];
  const ready = isReplacing
    ? messages.filter((message) => !isOfOverlay(message))
    : withoutReopened(messages);
  for (const message of ready) {
    send(message);
  }
}

/**
 * Adds an object to a map, or removes it. The page gets the events of that afterwards, since it can
 * change or remove the element in one of them, which neither Leaflet nor the element could take
 * halfway.
 *
 * @param change - Does it.
 */
export function tellAfter(change: () => void): void {
  changes += 1;
  try {
    change();
  } finally {
    changes -= 1;
    sendWaiting();
  }
}

/** Starts to replace objects, and gives what ends it. */
function startReplacing(): () => void {
  replacements += 1;
  return () => {
    replacements -= 1;
    sendWaiting();
  };
}

/**
 * Replaces the object of an element. What closes and opens again in the meantime, such as the popup
 * of a marker, has stayed open for the page, so there are no events of that.
 *
 * @param replace - Replaces it.
 */
export function whileReplacing(replace: () => void): void {
  const end = startReplacing();
  try {
    replace();
  } finally {
    end();
  }
}

/** Does the same for an element that is moved in the page, which the browser does in several steps. */
export function whileMoving(): void {
  queueMicrotask(startReplacing());
}

/**
 * Dispatches events of a Leaflet object on its element.
 *
 * @param leaflet - The object.
 * @param types - The names of the events.
 * @param element - The element.
 * @returns A function that ends it.
 */
export function passOn(
  leaflet: Evented,
  types: readonly string[],
  element: HTMLElement,
): () => void {
  const listener = (event: LeafletEvent): void => {
    const { type, target, propagatedFrom } = event;
    const data = Object.fromEntries(
      Object.entries(event).filter(([name]) => !OF_LEAFLET.has(name)),
    );
    if (target instanceof FeatureGroup && propagatedFrom !== undefined) {
      data["layer"] = memberOf<unknown>(target, propagatedFrom);
    }
    const message: Message = { element, type, data };
    if (changes > 0 || (replacements > 0 && isOfOverlay(message))) {
      waiting.push(message);
    } else {
      send(message);
    }
  };
  const names = types.join(" ");
  leaflet.on(names, listener);
  return () => {
    leaflet.off(names, listener);
  };
}
