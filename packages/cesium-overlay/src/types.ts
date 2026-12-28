import type { CesiumWorkerViewerLike, CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";

/**
 * The parts of a CesiumJS `Viewer` that {@link CesiumOverlay} uses. Any
 * `Viewer` or `CesiumWidget` satisfies it.
 */
export interface CesiumOverlayViewer {
  /** The viewer's scene. */
  readonly scene: Omit<CesiumWorkerViewerLike["scene"], "canvas"> & {
    /** The canvas that the scene renders to. */
    readonly canvas: HTMLCanvasElement;
    /** The scene's mode. Only `SceneMode.SCENE3D` can be drawn over. */
    readonly mode: number;
    /** The event that is raised after each frame. */
    readonly postRender: {
      /** Adds a listener, and returns the function that removes it. */
      readonly addEventListener: (listener: () => void) => () => void;
    };
  };
}

/** What a {@link CesiumOverlayDraw} gets besides the camera. */
export interface CesiumOverlayDrawOptions {
  /**
   * The physical pixels in one CSS pixel. For a sharp image, make it this many
   * times as large as the `width` and `height` of the camera.
   */
  readonly pixelRatio: number;
  /**
   * Is aborted when the image is not needed any more, since the camera has
   * moved, another one is asked for or the overlay is destroyed.
   */
  readonly signal: AbortSignal;
}

/**
 * Draws the image for one camera, for example in a worker. The overlay takes
 * the image over, so do not use it afterwards. Give `undefined` when there is
 * nothing to draw.
 */
export type CesiumOverlayDraw = (
  camera: CesiumWorkerViewport,
  options: CesiumOverlayDrawOptions,
) => Promise<ImageBitmap | undefined>;

/** Options of a {@link CesiumOverlay}. */
export interface CesiumOverlayOptions {
  /** Draws the image for one camera. */
  readonly draw: CesiumOverlayDraw;
  /**
   * Whether the canvas is hidden while the camera moves. Otherwise the last
   * image stays where it is on the screen until the next one is drawn.
   *
   * @defaultValue `true`
   */
  readonly hideWhileMoving?: boolean;
  /**
   * How long the camera has to be still before the next image is drawn, in
   * milliseconds.
   *
   * @defaultValue `150`
   */
  readonly delay?: number;
  /**
   * Is called with the error of a drawing that failed. The canvas is hidden
   * then, until the next drawing.
   *
   * @defaultValue `console.error`
   */
  readonly onError?: (error: unknown) => void;
}
