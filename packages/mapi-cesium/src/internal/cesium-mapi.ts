import type { ContainerPoint, LatLngAlt, Mapi } from "@mapez/mapi";
import { Cartesian3 } from "cesium";
import type { CesiumViewerLike } from "../types.js";

/**
 * A {@link @mapez/mapi!Mapi | Mapi} backed by a CesiumJS viewer. Each call
 * reads the scene's current camera, so one instance stays correct as the
 * camera moves.
 *
 * Positions are placed on the default ellipsoid (WGS 84 unless changed), with
 * `alt` as the height in metres above it. The result is in CSS pixels relative
 * to the scene's canvas, which fills the viewer's container.
 *
 * When Cesium cannot project a position, both coordinates are `NaN`.
 * Positions on the far side of the globe are still projected; Cesium does not
 * test them for occlusion.
 *
 * @example
 * ```ts
 * import { Viewer } from "cesium";
 * import { CesiumMapi } from "@mapez/mapi-cesium";
 *
 * const viewer = new Viewer("cesiumContainer");
 * const mapi = new CesiumMapi(viewer);
 *
 * mapi.latLngAltToContainerPoint({ lat: 27.9881, lng: 86.925, alt: 8848 });
 * ```
 */
export class CesiumMapi implements Mapi {
  readonly #viewer: CesiumViewerLike;

  /**
   * @param viewer - The Cesium `Viewer` (or `CesiumWidget`) to project with.
   */
  constructor(viewer: CesiumViewerLike) {
    this.#viewer = viewer;
  }

  /**
   * Projects a position with the scene's `cartesianToCanvasCoordinates`.
   * Bound to the instance, so it can be passed around as a plain function.
   *
   * @param latLngAlt - The position to project.
   * @returns The pixel position relative to the viewer's container, or `NaN`
   * coordinates when Cesium cannot project the position.
   */
  readonly latLngAltToContainerPoint = ({ lat, lng, alt = 0 }: LatLngAlt): ContainerPoint => {
    const position = Cartesian3.fromDegrees(lng, lat, alt);
    const point = this.#viewer.scene.cartesianToCanvasCoordinates(position);
    return point === undefined ? { x: Number.NaN, y: Number.NaN } : { x: point.x, y: point.y };
  };
}
