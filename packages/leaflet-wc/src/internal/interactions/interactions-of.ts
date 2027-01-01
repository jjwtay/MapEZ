import { type InteractionOptions, interactionsFor } from "@mapez/interactions";
import type { Map as LeafletMap } from "leaflet";
import { leafletAdapter } from "./leaflet-adapter.js";
import type { Interactions } from "./types.js";

/**
 * Gives the registry of a map, which decides which of its layers gets an event: the topmost one that
 * has something there.
 *
 * It is for layers that Leaflet knows nothing about, such as canvases that cover all of the map and
 * images of a server. They join and leave at any time. The events of Leaflet stay as they are: it
 * gets every event that no layer has a hit for.
 *
 * There is one registry for a map, also when several copies of this library are on the page, such as
 * in modules that are loaded with `import()`.
 *
 * @param map - The Leaflet map, such as the `leaflet` of a `<leaflet-map>`.
 * @param options - Options to change for the whole map.
 * @returns The registry of the map.
 *
 * @example
 * ```ts
 * const registration = interactionsOf(map).add({
 *   element: canvas,
 *   hitTest: (point) => aircraft.find((one) => one.isAt(point)),
 *   on: {
 *     click: ({ hit, latlng }) => map.openPopup(hit.name, latlng),
 *   },
 * });
 *
 * registration.remove();
 * ```
 */
export function interactionsOf(map: LeafletMap, options?: InteractionOptions): Interactions {
  return interactionsFor(map, () => leafletAdapter(map), options);
}
