import type { Camera } from "cesium";

/**
 * A 3D vector in Earth-centred, Earth-fixed (ECEF) world coordinates, in
 * metres. A plain object, so it survives `postMessage`.
 */
export interface Vector3 {
  /** The x component. */
  readonly x: number;
  /** The y component. */
  readonly y: number;
  /** The z component. */
  readonly z: number;
}

/**
 * Everything a {@link CesiumWorkerMapi} needs to reproduce a Cesium camera's
 * projection: the camera's world position and orientation, its perspective
 * frustum and the canvas size. All fields are plain data, so a viewport can be
 * sent to a worker with `postMessage`.
 *
 * Read one from a viewer on the main thread with
 * {@link getCesiumWorkerViewport}.
 */
export interface CesiumWorkerViewport {
  /** The camera's position in world coordinates (`camera.positionWC`). */
  readonly position: Vector3;
  /** The camera's view direction in world coordinates (`camera.directionWC`). */
  readonly direction: Vector3;
  /** The camera's up direction in world coordinates (`camera.upWC`). */
  readonly up: Vector3;
  /** The camera's right direction in world coordinates (`camera.rightWC`). */
  readonly right: Vector3;
  /**
   * The frustum's field of view in radians (`PerspectiveFrustum#fov`). As in
   * Cesium, it spans the wider of the canvas's width and height. Must be
   * greater than 0 and less than π.
   */
  readonly fov: number;
  /** Distance to the near plane in metres. Must be greater than 0. */
  readonly near: number;
  /** Distance to the far plane in metres. Must be greater than `near`. */
  readonly far: number;
  /** Canvas width in CSS pixels (`canvas.clientWidth`). */
  readonly width: number;
  /** Canvas height in CSS pixels (`canvas.clientHeight`). */
  readonly height: number;
}

/**
 * The parts of a CesiumJS `Viewer` that {@link getCesiumWorkerViewport}
 * reads. Any `Viewer` or `CesiumWidget` satisfies it.
 */
export interface CesiumWorkerViewerLike {
  /** The viewer's scene. */
  readonly scene: {
    /** The scene's camera. */
    readonly camera: Pick<Camera, "positionWC" | "directionWC" | "upWC" | "rightWC" | "frustum">;
    /** The canvas the scene renders to. */
    readonly canvas: Pick<HTMLCanvasElement, "clientWidth" | "clientHeight">;
  };
}
