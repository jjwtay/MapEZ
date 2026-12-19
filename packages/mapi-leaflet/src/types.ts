import type { ContainerPoint, LatLngAlt } from "@mapez/mapi";

/**
 * The part of a Leaflet `Map` that {@link LeafletMapi} uses. Any
 * `L.Map` satisfies it, so `@mapez/mapi-leaflet` does not depend on
 * Leaflet's type definitions.
 */
export interface LeafletMapLike {
  /**
   * Leaflet's `Map#latLngToContainerPoint`.
   *
   * @param latlng - The position to project.
   * @returns The pixel position relative to the map container.
   */
  latLngToContainerPoint(latlng: LatLngAlt): ContainerPoint;
}
