/**
 * A registry of the layers of a map, which gives each event to the topmost layer that has something
 * there, and to no other. It works with any Leaflet 2 map, with and without the elements of
 * `@mapez/leaflet-wc`.
 *
 * @packageDocumentation
 * @module @mapez/leaflet-wc/interactions
 */
export { interactionsOf } from "./internal/interactions/interactions-of.js";
export type {
  HitTestContext,
  InteractionEvent,
  InteractionHandlers,
  InteractionPosition,
  Interactions,
  InteractiveLayer,
} from "./internal/interactions/types.js";
export type {
  InteractionOptions,
  InteractionRegistration,
  InteractionTimes,
  InteractionType,
  NoHit,
} from "@mapez/interactions";
