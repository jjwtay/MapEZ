import type { ContainerPoint, LatLngAlt, Mapi } from "@mapez/mapi";
import type { CesiumWorkerMapiOptions, CesiumWorkerViewport } from "../types.js";
import { Ellipsoid } from "./ellipsoid.js";
import { Horizon } from "./horizon.js";
import { Projection } from "./projection.js";

/**
 * A {@link @mapez/mapi!Mapi | Mapi} that reproduces a Cesium camera's
 * projection without a `Viewer`, `Scene` or WebGL, so it can run in a web
 * worker. It has the maths of the camera itself, from a
 * {@link CesiumWorkerViewport}, and does not load Cesium.
 *
 * The worker cannot see the viewer, so keep it in sync: read the viewport on
 * the main thread with {@link getCesiumWorkerViewport}, post it to the worker
 * and pass it to {@link CesiumWorkerMapi.setViewport} whenever the camera
 * moves or the canvas resizes.
 *
 * Positions are placed on WGS 84, or on the `ellipsoid` of the options, with
 * `alt` as the height in metres above it. Positions behind the camera give
 * `NaN` coordinates; positions on the far side of the globe are still
 * projected, and {@link CesiumWorkerMapi.isBeyondHorizon} tells them apart. Only 3D scene mode (a perspective camera) is supported.
 *
 * @example
 * ```ts
 * // worker.ts
 * import { CesiumWorkerMapi, type CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
 *
 * let mapi: CesiumWorkerMapi | undefined;
 * self.onmessage = (event: MessageEvent<CesiumWorkerViewport>) => {
 *   if (mapi) mapi.setViewport(event.data);
 *   else mapi = new CesiumWorkerMapi(event.data);
 *
 *   const point = mapi.latLngAltToContainerPoint({ lat: 27.9881, lng: 86.925, alt: 8848 });
 * };
 * ```
 */
export class CesiumWorkerMapi implements Mapi {
  readonly #ellipsoid: Ellipsoid;
  #projection: Projection;
  #horizon: Horizon;

  /**
   * @param viewport - The camera and canvas to project with.
   * @param options - The ellipsoid, when it is not WGS 84.
   * @throws RangeError if `width`, `height`, `near` or a radius of the
   * ellipsoid is not a finite number greater than zero, `fov` is not between 0
   * and π, or `far` is not greater than `near`.
   */
  constructor(viewport: CesiumWorkerViewport, options: CesiumWorkerMapiOptions = {}) {
    this.#ellipsoid = new Ellipsoid(options.ellipsoid);
    this.#projection = new Projection(viewport);
    this.#horizon = new Horizon(this.#projection.position, this.#ellipsoid.radii);
  }

  /**
   * Replaces the viewport after the camera moves or the canvas resizes. An
   * invalid viewport throws and leaves the current one in place.
   *
   * @param viewport - The new camera and canvas.
   * @throws RangeError under the same conditions as the constructor.
   */
  setViewport(viewport: CesiumWorkerViewport): void {
    this.#projection = new Projection(viewport);
    this.#horizon = new Horizon(this.#projection.position, this.#ellipsoid.radii);
  }

  /**
   * Projects a position with the current viewport. Bound to the instance, so
   * it can be passed around as a plain function.
   *
   * @param latLngAlt - The position to project.
   * @returns The pixel position relative to the canvas's top-left corner, or
   * `NaN` coordinates for positions behind the camera.
   */
  readonly latLngAltToContainerPoint = (latLngAlt: LatLngAlt): ContainerPoint => {
    const pixels: [x: number, y: number] = [Number.NaN, Number.NaN];
    this.#projection.project(this.#worldOf(latLngAlt), pixels);
    const [x, y] = pixels;
    return { x, y };
  };

  /**
   * How far a position is in front of the camera, along its view direction.
   * Use it to cut a shape that is partly behind the camera, since positions
   * there have no pixels. Bound to the instance.
   *
   * @param latLngAlt - The position to measure to.
   * @returns The distance in metres, which is negative behind the camera.
   */
  readonly depthOf = (latLngAlt: LatLngAlt): number =>
    this.#projection.depthOf(...this.#worldOf(latLngAlt));

  /**
   * Whether the globe hides a position from the camera. Something high can be
   * seen where the ground below it cannot. Terrain is not taken into account.
   * Bound to the instance.
   *
   * @param latLngAlt - The position to look for.
   * @returns Whether it is behind the globe. A position behind the camera is
   * not, unless the globe is between them.
   */
  readonly isBeyondHorizon = (latLngAlt: LatLngAlt): boolean =>
    this.#horizon.hides(...this.#worldOf(latLngAlt));

  /**
   * Projects many points at once, much faster than one by one. The result is
   * the same as that of {@link CesiumWorkerMapi.latLngAltToContainerPoint}.
   *
   * @param points - The points, from {@link preparePoints} with the same
   * ellipsoid as this one.
   * @returns The `x` and `y` of each point one after another, which are `NaN`
   * behind the camera.
   */
  projectPoints(points: Float64Array): Float64Array<ArrayBuffer>;
  /**
   * Projects many points at once into an array of your own, so that one can be
   * used again for each camera.
   *
   * @param points - The points, from {@link preparePoints} with the same
   * ellipsoid as this one.
   * @param pixels - The array to write to, with room for two numbers for each
   * point.
   * @returns `pixels`, with the `x` and `y` of each point one after another,
   * which are `NaN` behind the camera.
   * @throws RangeError if `pixels` is too short.
   *
   * @example
   * ```ts
   * const points = preparePoints(lngLatAlts); // once
   * const pixels = new Float32Array((points.length / 3) * 2);
   *
   * mapi.setViewport(viewport); // for each new camera
   * mapi.projectPoints(points, pixels);
   * ```
   */
  projectPoints<Pixels extends Float32Array | Float64Array>(
    points: Float64Array,
    pixels: Pixels,
  ): Pixels;
  projectPoints(
    points: Float64Array,
    pixels: Float32Array | Float64Array = new Float64Array((points.length / 3) * 2),
  ): Float32Array | Float64Array {
    const needed = (points.length / 3) * 2;
    if (pixels.length < needed) {
      throw new RangeError(`pixels must have room for ${needed} numbers, got ${pixels.length}`);
    }
    this.#projection.project(points, pixels);
    return pixels;
  }

  #worldOf({ lat, lng, alt = 0 }: LatLngAlt): readonly [x: number, y: number, z: number] {
    const world: [x: number, y: number, z: number] = [0, 0, 0];
    this.#ellipsoid.place(lng, lat, alt, world, 0);
    return world;
  }
}
