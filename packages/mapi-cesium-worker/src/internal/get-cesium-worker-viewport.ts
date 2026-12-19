import type { CesiumWorkerViewerLike, CesiumWorkerViewport, Vector3 } from "../types.js";

const toVector3 = ({ x, y, z }: Vector3): Vector3 => ({ x, y, z });

/**
 * Reads a viewer's current camera and canvas size into a
 * {@link CesiumWorkerViewport} to send to a worker. Call it on the main
 * thread whenever the camera moves or the canvas resizes, for example from
 * `viewer.scene.postRender`.
 *
 * @param viewer - The Cesium `Viewer` (or `CesiumWidget`) to read.
 * @returns Plain data that can be passed to `postMessage`.
 * @throws Error if the camera does not use a `PerspectiveFrustum`, such as in
 * 2D or Columbus view with an orthographic camera.
 *
 * @example
 * ```ts
 * import { getCesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
 *
 * const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
 * viewer.scene.postRender.addEventListener(() => {
 *   worker.postMessage(getCesiumWorkerViewport(viewer));
 * });
 * ```
 */
export function getCesiumWorkerViewport(viewer: CesiumWorkerViewerLike): CesiumWorkerViewport {
  const { camera, canvas } = viewer.scene;
  const { frustum } = camera;
  if (!("fov" in frustum) || typeof frustum.fov !== "number") {
    throw new Error("CesiumWorkerMapi requires a camera with a PerspectiveFrustum");
  }
  return {
    position: toVector3(camera.positionWC),
    direction: toVector3(camera.directionWC),
    up: toVector3(camera.upWC),
    right: toVector3(camera.rightWC),
    fov: frustum.fov,
    near: frustum.near,
    far: frustum.far,
    width: canvas.clientWidth,
    height: canvas.clientHeight,
  };
}
