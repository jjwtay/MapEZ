import {
  type Cartesian2,
  Cartesian3,
  Cartographic,
  Ellipsoid,
  EllipsoidalOccluder,
  type Scene,
  SceneMode,
} from "cesium";
import { type Place, placeOf } from "../place.js";

/** Whether the globe does not hide a place that is so high. */
function isSeen({ ellipsoid, camera }: Scene, place: Cartesian3, height: number): boolean {
  const { x, y, z } = ellipsoid.radii;
  // The ground can be below the sea, which would hide it.
  const earth =
    height < 0 ? new Ellipsoid(x + height - 1, y + height - 1, z + height - 1) : ellipsoid;
  return new EllipsoidalOccluder(earth, camera.positionWC).isPointVisible(place);
}

/**
 * Says where a place is on the canvas of CesiumJS.
 *
 * @returns The pixel, or `undefined` when the place is not seen from here. It can be beside the canvas.
 */
export function pixelOf(scene: Scene, place: Place): Cartesian2 | undefined {
  if (scene.mode === SceneMode.MORPHING) {
    return undefined;
  }
  const { lat, lng, alt } = placeOf(place);
  // There is no globe if the app has made one without.
  const globe: typeof scene.globe | undefined = scene.globe;
  const height = alt ?? globe?.getHeight(Cartographic.fromDegrees(lng, lat)) ?? 0;
  const position = Cartesian3.fromDegrees(lng, lat, height);
  return scene.mode === SceneMode.SCENE3D && !isSeen(scene, position, height)
    ? undefined
    : scene.cartesianToCanvasCoordinates(position);
}
