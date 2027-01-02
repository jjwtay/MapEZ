/**
 * Gives each event of a map to the topmost layer that has something there, and to no other. Layers can
 * ask a server first. It knows no map library: a {@link MapAdapter} says how one works.
 *
 * @packageDocumentation
 * @module @mapez/interactions
 */
export { copyEvent } from "./internal/copy-event.js";
export { dispatchOn } from "./internal/dispatch-on.js";
export { askOnClick, handlersFor } from "./internal/element-layer.js";
export { interactionsFor } from "./internal/interactions-for.js";
export { fromTop } from "./internal/stacking.js";
export type {
  DrawnOnPage,
  EventPosition,
  HitTestContext,
  InteractionEvent,
  InteractionHandlers,
  InteractionOptions,
  InteractionRegistration,
  Interactions,
  InteractionTimes,
  InteractionType,
  InteractiveLayer,
  MapAdapter,
  NoHit,
} from "./types.js";
