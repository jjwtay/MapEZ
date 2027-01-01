import type {
  DrawnOnPage,
  HitTestContext as AnyHitTestContext,
  InteractionEvent as AnyInteractionEvent,
  InteractionHandlers as AnyInteractionHandlers,
  Interactions as AnyInteractions,
  InteractiveLayer as AnyInteractiveLayer,
} from "@mapez/interactions";
import type { LatLng, Map as LeafletMap, Point } from "leaflet";

/** Where an event is on the map. */
export interface InteractionPosition {
  /** The map. */
  readonly map: LeafletMap;
  /** Where the event is, in degrees. */
  readonly latlng: LatLng;
  /** Where the event is in the map's container, in pixels. */
  readonly containerPoint: Point;
  /** Where the event is in the map's layers, in pixels. */
  readonly layerPoint: Point;
  /** The browser's event. */
  readonly originalEvent: MouseEvent;
}

/** What a layer is told when it is asked for a hit, with where the event is on the Leaflet map. */
export type HitTestContext = AnyHitTestContext<InteractionPosition>;

/**
 * An event that a layer gets, with where it is on the Leaflet map.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export type InteractionEvent<Hit = unknown> = AnyInteractionEvent<Hit, InteractionPosition>;

/**
 * What to call for each event. A layer is asked only for the events that it has a handler for.
 *
 * @typeParam Hit - What the layer's `hitTest` gives.
 */
export type InteractionHandlers<Hit = unknown> = AnyInteractionHandlers<Hit, InteractionPosition>;

/**
 * A layer that takes part in the events of a Leaflet map. Its `element` says where it is among the
 * others.
 *
 * @typeParam Hit - What `hitTest` gives.
 */
export type InteractiveLayer<Hit = unknown> = AnyInteractiveLayer<Hit, InteractionPosition> &
  DrawnOnPage;

/**
 * The layers of a Leaflet map that take part in its events. Get it with {@link interactionsOf}.
 */
export type Interactions = AnyInteractions<InteractionPosition, DrawnOnPage>;
