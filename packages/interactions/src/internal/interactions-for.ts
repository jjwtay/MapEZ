import type {
  DrawnOnPage,
  EventPosition,
  InteractionOptions,
  Interactions,
  MapAdapter,
} from "../types.js";
import { Registry } from "./registry.js";

/** Where a map has its registry. All copies of this library on a page have the same symbol. */
const KEY: unique symbol = Symbol.for("@mapez/interactions");

/** What is at the symbol is from this library, so only its form is looked at. */
const isInteractions = <At extends EventPosition, Place extends object>(
  value: unknown,
): value is Interactions<At, Place> =>
  typeof value === "object" && value !== null && "add" in value && "setOptions" in value;

/**
 * Gives the registry of a map, which decides which of its layers gets an event: the topmost one that
 * has something there. The map library gets every event that no layer has a hit for.
 *
 * This is for those who write a package for a map library. For Leaflet there is `interactionsOf` in
 * `@mapez/leaflet-wc/interactions`.
 *
 * There is one registry for a map, also when several copies of this library are on the page, such as
 * in modules that are loaded with `import()`.
 *
 * @typeParam At - Where an event is, in the map library.
 * @typeParam Place - What a layer needs to have a place among the others, such as an element.
 * @param map - The map of the library.
 * @param adapt - Says how the library works with this map. It is called once for each map.
 * @param options - Options to change for the whole map.
 * @returns The registry of the map.
 *
 * @example
 * ```ts
 * const interactions = interactionsFor(map, () => ({
 *   container: map.element,
 *   positionOf: (originalEvent) => ({
 *     originalEvent,
 *     containerPoint: map.pixelOf(originalEvent),
 *     lngLat: map.lngLatOf(originalEvent),
 *   }),
 *   fromTop: (items, placeOf) => fromTop(items, placeOf, map.element),
 *   isStillAt: ({ containerPoint, lngLat }) => map.isAt(lngLat, containerPoint),
 * }));
 *
 * interactions.add({
 *   element: canvas,
 *   hitTest: (point) => aircraft.find((one) => one.isAt(point)),
 *   on: { click: ({ hit, lngLat }) => open(hit, lngLat) },
 * });
 * ```
 */
export function interactionsFor<At extends EventPosition, Place extends object = DrawnOnPage>(
  map: object,
  adapt: () => MapAdapter<At, Place>,
  options?: InteractionOptions,
): Interactions<At, Place> {
  const existing: unknown = Reflect.get(map, KEY);
  const interactions = isInteractions<At, Place>(existing) ? existing : new Registry(adapt());
  if (interactions !== existing) {
    Object.defineProperty(map, KEY, { value: interactions });
  }
  if (options) {
    interactions.setOptions(options);
  }
  return interactions;
}
