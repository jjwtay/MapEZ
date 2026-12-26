import type { CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import type { CesiumOverlayDraw, CesiumOverlayOptions, CesiumOverlayViewer } from "../types.js";
import { hasMoved } from "./has-moved.js";
import { readCamera } from "./read-camera.js";

const STYLE: Partial<CSSStyleDeclaration> = {
  position: "absolute",
  top: "0",
  left: "0",
  width: "100%",
  height: "100%",
  // The pointer belongs to the map below.
  pointerEvents: "none",
  visibility: "hidden",
};

/**
 * A canvas over the whole view of a CesiumJS viewer, with an image that you
 * draw for its camera. It is hidden when the camera moves, and drawn again
 * when the camera has been still for a moment.
 *
 * The canvas is always on top: terrain, buildings and entities of Cesium never
 * hide what is on it. It ignores the pointer, so the map works as before.
 *
 * Only the 3D scene mode with a perspective camera is supported. In other
 * modes the canvas is hidden.
 *
 * @example
 * ```ts
 * import { CesiumOverlay } from "@mapez/cesium-overlay";
 * import { CesiumWorkerMapi } from "@mapez/mapi-cesium-worker";
 *
 * const overlay = new CesiumOverlay(viewer, {
 *   draw: async (camera, { pixelRatio }) => {
 *     const canvas = new OffscreenCanvas(camera.width * pixelRatio, camera.height * pixelRatio);
 *     const context = canvas.getContext("2d")!;
 *     context.scale(pixelRatio, pixelRatio);
 *     const { x, y } = new CesiumWorkerMapi(camera).latLngAltToContainerPoint({
 *       lat: 27.9881,
 *       lng: 86.925,
 *       alt: 8848,
 *     });
 *     context.fillText("Mount Everest", x, y);
 *     return canvas.transferToImageBitmap();
 *   },
 * });
 *
 * overlay.redraw(); // after what you draw has changed
 * overlay.destroy();
 * ```
 */
export class CesiumOverlay {
  /** The canvas, for example to set its `className` or opacity. */
  readonly canvas: HTMLCanvasElement = document.createElement("canvas");
  /** Whether the canvas is hidden while the camera moves. */
  hideWhileMoving: boolean;
  readonly #viewer: CesiumOverlayViewer;
  readonly #draw: CesiumOverlayDraw;
  readonly #delay: number;
  readonly #onError: (error: unknown) => void;
  readonly #stopListening: () => void;
  /** The camera when it last moved. */
  #camera: CesiumWorkerViewport | undefined;
  #isMoving = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #frame = 0;
  #drawing: AbortController | undefined;
  #isDestroyed = false;

  /**
   * @param viewer - The Cesium `Viewer` (or `CesiumWidget`) to draw over.
   * @param options - The function that draws, and when to call it.
   */
  constructor(viewer: CesiumOverlayViewer, options: CesiumOverlayOptions) {
    const { draw, hideWhileMoving = true, delay = 150, onError } = options;
    this.#viewer = viewer;
    this.#draw = draw;
    this.#delay = delay;
    this.#onError = onError ?? ((error) => console.error(error));
    this.hideWhileMoving = hideWhileMoving;
    Object.assign(this.canvas.style, STYLE);
    viewer.scene.canvas.after(this.canvas);
    this.#stopListening = viewer.scene.postRender.addEventListener(() => this.#check());
    this.#camera = readCamera(viewer);
    this.redraw();
  }

  /**
   * Draws a new image for the same camera, for example after the data has
   * changed. The old one stays until the new one is there. While the camera
   * moves this does nothing, since a new image follows anyway.
   */
  redraw(): void {
    if (!this.#isDestroyed && !this.#isMoving && this.#camera !== undefined) {
      void this.#show(this.#camera);
    }
  }

  /** Removes the canvas, and cancels the drawing that is on its way. */
  destroy(): void {
    this.#isDestroyed = true;
    this.#stopListening();
    this.#cancel();
    this.canvas.remove();
  }

  /** After each frame: finds out whether the camera has moved. */
  #check(): void {
    const camera = readCamera(this.#viewer);
    if (camera === undefined) {
      this.#camera = undefined;
      this.#cancel();
      this.#hide();
      return;
    }
    if (this.#camera !== undefined && !hasMoved(this.#camera, camera)) {
      return;
    }
    this.#camera = camera;
    this.#cancel();
    if (this.hideWhileMoving) {
      this.#hide();
    }
    this.#isMoving = true;
    // Not by the frames of Cesium: with `requestRenderMode` there are none when nothing moves.
    this.#timer = setTimeout(() => this.#stop(), this.#delay);
  }

  /**
   * The delay is over, but a slow frame can take longer than that. If one is due, it comes before
   * ours, and cancels this when the camera is still moving.
   */
  #stop(): void {
    this.#frame = requestAnimationFrame(() => {
      this.#isMoving = false;
      this.redraw();
    });
  }

  async #show(camera: CesiumWorkerViewport): Promise<void> {
    this.#cancel();
    const drawing = new AbortController();
    this.#drawing = drawing;
    const { signal } = drawing;
    try {
      const image = await this.#draw(camera, { pixelRatio: devicePixelRatio, signal });
      if (signal.aborted) {
        image?.close();
      } else if (image === undefined) {
        this.#hide();
      } else {
        this.canvas.width = image.width;
        this.canvas.height = image.height;
        this.canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(image);
        this.canvas.style.visibility = "";
      }
    } catch (error) {
      if (!signal.aborted) {
        this.#hide();
        this.#onError(error);
      }
    }
  }

  #hide(): void {
    this.canvas.style.visibility = "hidden";
  }

  #cancel(): void {
    clearTimeout(this.#timer);
    cancelAnimationFrame(this.#frame);
    this.#isMoving = false;
    this.#drawing?.abort();
  }
}
