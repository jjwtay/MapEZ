import type {
  EventPosition,
  HitTestContext,
  InteractionEvent,
  InteractionHandlers,
  InteractionType,
} from "../types.js";

const TYPES: readonly InteractionType[] = [
  "click",
  "dblclick",
  "contextmenu",
  "pointerdown",
  "pointerup",
  "pointerover",
  "pointermove",
  "pointerout",
];

/**
 * Gives the handlers of a layer whose listeners come and go, such as those of an element. There is
 * one for each event that somebody listens to at the time, so the layer is asked for no other.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 * @typeParam At - Where an event is, in the map library.
 * @param isListening - Says whether somebody listens to an event.
 * @param tell - Gets each event.
 * @returns The handlers, for `on` of the layer.
 */
export function handlersFor<Hit, At extends EventPosition>(
  isListening: (type: InteractionType) => boolean,
  tell: (event: InteractionEvent<Hit, At>) => void,
): InteractionHandlers<Hit, At> {
  const on: InteractionHandlers<Hit, At> = {};
  for (const type of TYPES) {
    Object.defineProperty(on, type, {
      get: () => (isListening(type) ? tell : undefined),
      enumerable: true,
    });
  }
  return on;
}

/**
 * Asks a server for a hit, if the event is one that can wait: `click` or `contextmenu`. An empty list
 * is no hit.
 *
 * @typeParam Found - What the server gives.
 * @param type - What the layer is asked for.
 * @param ask - Asks the server, or gives `undefined` at once when there is nothing to ask for.
 * @returns The answer, or `undefined` when nothing is asked.
 */
export function askOnClick<Found>(
  type: HitTestContext["type"],
  ask: () => Promise<Found> | undefined,
): Promise<Found | undefined> | undefined {
  return type === "click" || type === "contextmenu"
    ? ask()?.then((found) => (Array.isArray(found) && found.length === 0 ? undefined : found))
    : undefined;
}
