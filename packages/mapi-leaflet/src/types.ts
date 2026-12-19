import type { ContainerPoint, LatLngAlt } from "@mapez/mapi";

/**
 * The part of a Leaflet 2 `Map` that {@link LeafletMapi} uses. Any Leaflet
 * `Map` satisfies it, so `@mapez/mapi-leaflet` needs nothing else from
 * Leaflet at runtime.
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
