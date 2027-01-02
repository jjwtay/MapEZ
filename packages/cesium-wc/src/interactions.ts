/**
 * A registry of the layers of a globe, which gives each event to the topmost layer that has something
 * there, and to no other. It works with any `Viewer` or `CesiumWidget` of CesiumJS, with and without
 * the elements of `@mapez/cesium-wc`.
 *
 * @packageDocumentation
 * @module @mapez/cesium-wc/interactions
 */
export { interactionsOf } from "./internal/interactions/interactions-of.js";
export type {
  DrawnInScene,
  DrawnOnGround,
  HitTestContext,
  InteractionEvent,
  InteractionHandlers,
  InteractionPosition,
  Interactions,
  InteractiveLayer,
  LayerPlace,
  Picked,
  PlaceOnGlobe,
} from "./internal/interactions/types.js";
export type { Globe } from "./internal/widget-of.js";
export type {
  DrawnOnPage,
  InteractionOptions,
  InteractionRegistration,
  InteractionTimes,
  InteractionType,
  NoHit,
} from "@mapez/interactions";
