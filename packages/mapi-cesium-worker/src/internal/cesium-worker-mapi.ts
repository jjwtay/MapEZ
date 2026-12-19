import type { ContainerPoint, LatLngAlt, Mapi } from "@mapez/mapi";
import { Cartesian3, Cartesian4, Matrix4, PerspectiveFrustum } from "cesium";
import type { CesiumWorkerViewport, Vector3 } from "../types.js";

/** The precomputed projection for one viewport. */
interface Projection {
  readonly viewProjection: Matrix4;
  readonly width: number;
  readonly height: number;
}

const scratchWorld = new Cartesian3();
const scratchClip = new Cartesian4();

const toCartesian3 = ({ x, y, z }: Vector3): Cartesian3 => new Cartesian3(x, y, z);

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite number greater than 0, got ${value}`);
  }
}

function createProjection(viewport: CesiumWorkerViewport): Projection {
  const { fov, near, far, width, height } = viewport;
  assertPositive("width", width);
  assertPositive("height", height);
  assertPositive("near", near);
  if (!(fov > 0 && fov < Math.PI)) {
    throw new RangeError(`fov must be greater than 0 and less than π, got ${fov}`);
  }
  if (!(far > near)) {
    throw new RangeError(`far (${far}) must be greater than near (${near})`);
  }

  const frustum = new PerspectiveFrustum({ fov, aspectRatio: width / height, near, far });
  const view = Matrix4.computeView(
    toCartesian3(viewport.position),
    toCartesian3(viewport.direction),
    toCartesian3(viewport.up),
    toCartesian3(viewport.right),
    new Matrix4(),
  );
  return {
    viewProjection: Matrix4.multiply(frustum.projectionMatrix, view, new Matrix4()),
    width,
    height,
  };
}

/**
 * A {@link @mapez/mapi!Mapi | Mapi} that reproduces a Cesium camera's
 * projection without a `Viewer`, `Scene` or WebGL, so it can run in a web
 * worker. It builds a Cesium `PerspectiveFrustum` and view matrix from a
 * {@link CesiumWorkerViewport}.
 *
 * The worker cannot see the viewer, so keep it in sync: read the viewport on
 * the main thread with {@link getCesiumWorkerViewport}, post it to the worker
 * and pass it to {@link CesiumWorkerMapi.setViewport} whenever the camera
 * moves or the canvas resizes.
 *
 * Positions are placed on the default ellipsoid (WGS 84 unless changed), with
 * `alt` as the height in metres above it. Positions behind the camera give
 * `NaN` coordinates; positions on the far side of the globe are still
 * projected. Only 3D scene mode (a perspective camera) is supported.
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
  #projection: Projection;

  /**
   * @param viewport - The camera and canvas to project with.
   * @throws RangeError if `width`, `height` or `near` is not a finite number
   * greater than zero, `fov` is not between 0 and π, or `far` is not greater
   * than `near`.
   */
  constructor(viewport: CesiumWorkerViewport) {
    this.#projection = createProjection(viewport);
  }

  /**
   * Replaces the viewport after the camera moves or the canvas resizes. An
   * invalid viewport throws and leaves the current one in place.
   *
   * @param viewport - The new camera and canvas.
   * @throws RangeError under the same conditions as the constructor.
   */
  setViewport(viewport: CesiumWorkerViewport): void {
    this.#projection = createProjection(viewport);
  }

  /**
   * Projects a position with the current viewport. Bound to the instance, so
   * it can be passed around as a plain function.
   *
   * @param latLngAlt - The position to project.
   * @returns The pixel position relative to the canvas's top-left corner, or
   * `NaN` coordinates for positions behind the camera.
   */
  readonly latLngAltToContainerPoint = ({ lat, lng, alt = 0 }: LatLngAlt): ContainerPoint => {
    const { viewProjection, width, height } = this.#projection;
    const world = Cartesian3.fromDegrees(lng, lat, alt, undefined, scratchWorld);
    const clip = Matrix4.multiplyByVector(
      viewProjection,
      Cartesian4.fromElements(world.x, world.y, world.z, 1, scratchClip),
      scratchClip,
    );
    if (!(clip.w > 0)) {
      return { x: Number.NaN, y: Number.NaN };
    }
    return {
      x: ((clip.x / clip.w + 1) / 2) * width,
      y: ((1 - clip.y / clip.w) / 2) * height,
    };
  };
}
