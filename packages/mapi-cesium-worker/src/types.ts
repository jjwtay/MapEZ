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

/** Options of {@link CesiumWorkerMapi} and {@link preparePoints}. */
export interface CesiumWorkerMapiOptions {
  /**
   * The radii of the ellipsoid in metres, such as `Ellipsoid.MOON.radii` of
   * Cesium. Set it when the viewer's globe is not WGS 84, or when
   * `Ellipsoid.default` of Cesium was changed.
   *
   * @defaultValue the radii of WGS 84
   */
  readonly ellipsoid?: Vector3;
}

/**
 * The parts of a CesiumJS `Viewer` that {@link getCesiumWorkerViewport}
 * reads. Any `Viewer` or `CesiumWidget` satisfies it.
 */
export interface CesiumWorkerViewerLike {
  /** The viewer's scene. */
  readonly scene: {
    /** The scene's camera. */
    readonly camera: {
      /** The camera's position in world coordinates. */
      readonly positionWC: Vector3;
      /** The camera's view direction in world coordinates. */
      readonly directionWC: Vector3;
      /** The camera's up direction in world coordinates. */
      readonly upWC: Vector3;
      /** The camera's right direction in world coordinates. */
      readonly rightWC: Vector3;
      /** The camera's frustum, which has to be a `PerspectiveFrustum`. */
      readonly frustum: {
        /** Distance to the near plane in metres. */
        readonly near: number;
        /** Distance to the far plane in metres. */
        readonly far: number;
      };
    };
    /** The canvas the scene renders to. */
    readonly canvas: Pick<HTMLCanvasElement, "clientWidth" | "clientHeight">;
  };
}
