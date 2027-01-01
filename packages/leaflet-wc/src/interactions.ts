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
  InteractionOptions,
  InteractionPosition,
  InteractionRegistration,
  InteractionTimes,
  InteractionType,
  Interactions,
  InteractiveLayer,
  NoHit,
} from "./internal/interactions/types.js";
