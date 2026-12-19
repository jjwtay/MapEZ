import type { ContainerPoint, LatLngAlt, Mapi } from "@mapez/mapi";
import type { LeafletMapLike } from "../types.js";

/**
 * A {@link @mapez/mapi!Mapi | Mapi} backed by a Leaflet map. Each call reads
 * the map's current view, so one instance stays correct as the map pans and
 * zooms.
 *
 * Leaflet projects onto a flat map, so altitude does not affect the result.
 *
 * @example
 * ```ts
 * import { Map } from "leaflet";
 * import { LeafletMapi } from "@mapez/mapi-leaflet";
 *
 * const map = new Map("map", { center: [51.5074, -0.1278], zoom: 10 });
 * const mapi = new LeafletMapi(map);
 *
 * mapi.latLngAltToContainerPoint({ lat: 51.5074, lng: -0.1278 });
 * ```
 */
export class LeafletMapi implements Mapi {
  readonly #map: LeafletMapLike;

  /**
   * @param map - The Leaflet map to project with.
   */
  constructor(map: LeafletMapLike) {
    this.#map = map;
  }

  /**
   * Projects a position with the map's `latLngToContainerPoint`. Bound to the
   * instance, so it can be passed around as a plain function.
   *
   * @param latLngAlt - The position to project.
   * @returns The pixel position relative to the map container.
   */
  readonly latLngAltToContainerPoint = (latLngAlt: LatLngAlt): ContainerPoint => {
    const { x, y } = this.#map.latLngToContainerPoint(latLngAlt);
    return { x, y };
  };
}
