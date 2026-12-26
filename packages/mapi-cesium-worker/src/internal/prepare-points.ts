import type { CesiumWorkerMapiOptions } from "../types.js";
import { Ellipsoid } from "./ellipsoid.js";

/**
 * Finds where many points are in the world, for
 * {@link CesiumWorkerMapi.projectPoints}. This is the slow part of a
 * projection and does not depend on the camera, so do it once, when the points
 * arrive.
 *
 * @param lngLatAlts - The longitude, latitude (in degrees) and altitude (in
 * metres above the ellipsoid) of each point, one after another:
 * `[lng, lat, alt, lng, lat, alt, …]`. The altitude cannot be left out.
 * @param options - Give the same `ellipsoid` as to the {@link CesiumWorkerMapi}.
 * @returns The world coordinates of each point in metres, as `x, y, z`. Its
 * buffer can be transferred to a worker.
 * @throws RangeError if there are not three numbers for each point, or a
 * radius of the ellipsoid is not a finite number greater than zero.
 *
 * @example
 * ```ts
 * import { CesiumWorkerMapi, preparePoints } from "@mapez/mapi-cesium-worker";
 *
 * const points = preparePoints([-0.1278, 51.5074, 0, 86.925, 27.9881, 8848]);
 * const mapi = new CesiumWorkerMapi(viewport);
 * const [x, y] = mapi.projectPoints(points);
 * ```
 */
export function preparePoints(
  lngLatAlts: ArrayLike<number>,
  options: CesiumWorkerMapiOptions = {},
): Float64Array<ArrayBuffer> {
  const { length } = lngLatAlts;
  if (length % 3 !== 0) {
    throw new RangeError(
      `lngLatAlts must have three numbers for each point, got ${length} numbers`,
    );
  }
  const ellipsoid = new Ellipsoid(options.ellipsoid);
  const points = new Float64Array(length);
  for (let index = 0; index < length; index += 3) {
    ellipsoid.place(
      lngLatAlts[index] ?? Number.NaN,
      lngLatAlts[index + 1] ?? Number.NaN,
      lngLatAlts[index + 2] ?? Number.NaN,
      points,
      index,
    );
  }
  return points;
}
