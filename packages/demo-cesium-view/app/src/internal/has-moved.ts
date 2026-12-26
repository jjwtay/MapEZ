import type { CesiumWorkerViewport, Vector3 } from "@mapez/mapi-cesium-worker";

/** A tenth of a millimeter, and for directions what is far less than a pixel. */
const [LENGTH, DIRECTION] = [1e-4, 1e-8];

const differs = (one: Vector3, other: Vector3, limit: number): boolean =>
  Math.abs(one.x - other.x) > limit ||
  Math.abs(one.y - other.y) > limit ||
  Math.abs(one.z - other.z) > limit;

/**
 * Whether an image for one camera is wrong for the other. Cesium says that the camera moves also
 * when only the last digit of a number has changed, which it does while nobody touches the map.
 */
export function hasMoved(one: CesiumWorkerViewport, other: CesiumWorkerViewport): boolean {
  return (
    differs(one.position, other.position, LENGTH) ||
    differs(one.direction, other.direction, DIRECTION) ||
    differs(one.up, other.up, DIRECTION) ||
    one.fov !== other.fov ||
    one.width !== other.width ||
    one.height !== other.height
  );
}
