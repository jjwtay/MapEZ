import { type InteractionOptions, interactionsFor } from "@mapez/interactions";
import { type Globe, widgetOf } from "../widget-of.js";
import { cesiumAdapter } from "./cesium-adapter.js";
import type { Interactions } from "./types.js";

/**
 * Gives the registry of a globe, which decides which of its layers gets an event: the topmost one that
 * has something there.
 *
 * It is for layers that have no element, such as canvases over the globe, entities, and imagery that
 * your app adds itself. They join and leave at any time, and share their order with the layer
 * elements.
 *
 * CesiumJS makes its own clicks when a button goes down and up. So a `ScreenSpaceEventHandler` still
 * gets a `LEFT_CLICK` where a layer has a hit. Listen to the `click` of the `<cesium-map>` instead.
 *
 * There is one registry for a globe, also when several copies of this library are on the page, such
 * as in modules that are loaded with `import()`.
 *
 * @param globe - The globe: a `Viewer`, or a `CesiumWidget` such as the `cesium` of a `<cesium-map>`.
 * @param options - Options to change for the whole map.
 * @returns The registry of the globe.
 *
 * @example
 * ```ts
 * const registration = interactionsOf(viewer).add({
 *   scene: true,
 *   hitTest: (_point, { pick }) => pick()?.id,
 *   on: {
 *     click: ({ hit, latlng }) => open(hit, latlng),
 *   },
 * });
 *
 * registration.remove();
 * ```
 */
export function interactionsOf(globe: Globe, options?: InteractionOptions): Interactions {
  const widget = widgetOf(globe);
  return interactionsFor(widget, () => cesiumAdapter(widget), options);
}
