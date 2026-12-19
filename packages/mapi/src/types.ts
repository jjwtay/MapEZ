/**
 * A geographic position in WGS 84 degrees, with an optional altitude.
 *
 * @example
 * ```ts
 * const london: LatLngAlt = { lat: 51.5074, lng: -0.1278 };
 * const everest: LatLngAlt = { lat: 27.9881, lng: 86.925, alt: 8848 };
 * ```
 */
export interface LatLngAlt {
  /** Latitude in degrees, from -90 to 90. */
  readonly lat: number;
  /** Longitude in degrees, from -180 to 180. */
  readonly lng: number;
  /**
   * Altitude in metres above the WGS 84 ellipsoid. Implementations that
   * project onto a flat plane may ignore it.
   *
   * @defaultValue `0`
   */
  readonly alt?: number;
}

/**
 * A pixel position relative to the top-left corner of a map's container
 * element. `x` grows to the right and `y` grows downwards.
 */
export interface ContainerPoint {
  /** Horizontal distance in pixels from the container's left edge. */
  readonly x: number;
  /** Vertical distance in pixels from the container's top edge. */
  readonly y: number;
}

/**
 * The map-library-agnostic interface that every `@mapez/mapi-*` package
 * implements. Code written against `Mapi` works unchanged with any of them.
 *
 * Implementations:
 * - `Proj4Mapi` from `@mapez/mapi-proj4`: a viewport's bounds and pixel size,
 *   projected with proj4js.
 * - `LeafletMapi` from `@mapez/mapi-leaflet`: wraps a Leaflet map.
 * - `CesiumMapi` from `@mapez/mapi-cesium`: wraps a CesiumJS viewer.
 * - `CesiumWorkerMapi` from `@mapez/mapi-cesium-worker`: reproduces a CesiumJS
 *   camera in a web worker.
 *
 * When a position cannot be projected, such as one behind a 3D camera,
 * implementations return `NaN` coordinates rather than throwing.
 *
 * @example
 * ```ts
 * import type { Mapi } from "@mapez/mapi";
 *
 * function placeMarker(mapi: Mapi, el: HTMLElement): void {
 *   const { x, y } = mapi.latLngAltToContainerPoint({ lat: 51.5, lng: -0.12 });
 *   el.style.transform = `translate(${x}px, ${y}px)`;
 * }
 * ```
 */
export interface Mapi {
  /**
   * Projects a geographic position to a pixel position within the map's
   * container.
   *
   * @param latLngAlt - The position to project.
   * @returns The pixel position relative to the container's top-left corner.
   */
  readonly latLngAltToContainerPoint: (latLngAlt: LatLngAlt) => ContainerPoint;
}
