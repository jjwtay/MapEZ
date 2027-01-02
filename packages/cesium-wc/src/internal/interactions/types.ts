import type {
  DrawnOnPage,
  HitTestContext as AnyHitTestContext,
  InteractionEvent as AnyInteractionEvent,
  InteractionHandlers as AnyInteractionHandlers,
  Interactions as AnyInteractions,
  InteractiveLayer as AnyInteractiveLayer,
} from "@mapez/interactions";
import type { LatLngAlt } from "@mapez/mapi";
import type { Cartesian2, Cartesian3, CesiumWidget, ImageryLayer } from "cesium";

/** Where something is on the globe. */
export interface PlaceOnGlobe {
  /** Where it is, in degrees, with the height in meters. `undefined` in the sky. */
  readonly latlng: LatLngAlt | undefined;
  /** Where it is, as CesiumJS has it. `undefined` in the sky. */
  readonly cartesian: Cartesian3 | undefined;
  /** Where it is on the canvas of CesiumJS, in pixels. */
  readonly containerPoint: Cartesian2;
}

/** What CesiumJS has drawn at a place. For a 3D tile, it is the `Cesium3DTileFeature`. */
export interface Picked {
  /** What the app has given as its `id`. For an entity, that is the `Entity`. */
  readonly id?: unknown;
  /** What it is a part of, such as a `Primitive`, a `Billboard` or a `Cesium3DTileset`. */
  readonly primitive?: unknown;
}

/** Where an event is on the map. */
export interface InteractionPosition extends PlaceOnGlobe {
  /** The globe. */
  readonly widget: CesiumWidget;
  /** The browser's event. */
  readonly originalEvent: MouseEvent;
  /**
   * Finds what CesiumJS has drawn there, such as an entity, with `scene.pick`. That is slow, so it is
   * done when it is first asked for, and only once for an event.
   *
   * @returns What `scene.pick` gives, or `undefined` when nothing is there.
   */
  readonly pick: () => Picked | undefined;
}

/** A layer that is an image on the ground. Its place among the others is that of the imagery layer. */
export interface DrawnOnGround {
  /**
   * The imagery layer, or a function that gives the current one. Where it is not shown, such as in
   * the sky or outside of its rectangle, the layer is not asked.
   */
  readonly imagery: ImageryLayer | (() => ImageryLayer | undefined);
}

/**
 * A layer of things in the scene, such as entities, models and 3D tiles. It is above all imagery, and
 * below what is drawn on the page.
 */
export interface DrawnInScene {
  /** Says that the layer is in the scene. */
  readonly scene: true;
}

/** What says where a layer is among the others. */
export type LayerPlace = DrawnOnPage | DrawnInScene | DrawnOnGround;

/** What a layer is told when it is asked for a hit, with where the event is on the globe. */
export type HitTestContext = AnyHitTestContext<InteractionPosition>;

/**
 * An event that a layer gets, with where it is on the globe.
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
 * A layer that takes part in the events of a globe.
 *
 * @typeParam Hit - What `hitTest` gives.
 */
export type InteractiveLayer<Hit = unknown> = AnyInteractiveLayer<Hit, InteractionPosition> &
  LayerPlace;

/** The layers of a globe that take part in its events. Get it with {@link interactionsOf}. */
export type Interactions = AnyInteractions<InteractionPosition, LayerPlace>;
