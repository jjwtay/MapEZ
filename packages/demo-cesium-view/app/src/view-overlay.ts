/** Keeps a canvas over a Cesium map up to date: hidden while the camera moves, and then drawn again. */
import { type CesiumWorkerViewport, getCesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import type { Viewer } from "@cesium/widgets";
import { hasMoved } from "./internal/has-moved.js";
import type { ViewClient } from "./view-protocol.js";

/** How long the camera has to be still before the canvas is drawn again, in milliseconds. */
const STILL = 150;

export class ViewOverlay {
  readonly #viewer: Viewer;
  readonly #client: ViewClient;
  readonly #canvas = document.createElement("canvas");
  readonly #onDrawn: (milliseconds: number) => void;
  #layers: readonly string[] = [];
  #drawing: AbortController | undefined;
  /** The camera of the last image, which can still be on its way. */
  #camera: CesiumWorkerViewport | undefined;
  /** The camera of the last frame that it moved in, and when that was. */
  #last: CesiumWorkerViewport | undefined;
  #movedAt = 0;
  /** Whether the canvas is hidden while the camera moves. Without it, it is seen to lag behind. */
  hidesWhileMoving = true;

  constructor(viewer: Viewer, client: ViewClient, onDrawn: (milliseconds: number) => void) {
    this.#viewer = viewer;
    this.#client = client;
    this.#onDrawn = onDrawn;
    this.#canvas.className = "view-overlay";
    // Over the canvas of Cesium, and under what else is on the map.
    viewer.canvas.after(this.#canvas);
    viewer.scene.postRender.addEventListener(() => this.#check());
    new ResizeObserver(() => void this.draw()).observe(viewer.canvas);
  }

  set layers(layers: readonly string[]) {
    this.#layers = layers;
    void this.draw();
  }

  /** After each frame: hides the image when the camera moves, and draws a new one when it stops. */
  #check(): void {
    const [camera, now] = [getCesiumWorkerViewport(this.#viewer), performance.now()];
    if (this.#last === undefined || hasMoved(this.#last, camera)) {
      this.#last = camera;
      this.#movedAt = now;
    }
    if (this.#camera === undefined || !hasMoved(this.#camera, camera)) {
      return;
    }
    if (now - this.#movedAt > STILL) {
      void this.draw();
    } else {
      this.#drawing?.abort();
      this.#canvas.hidden = this.hidesWhileMoving;
    }
  }

  async draw(): Promise<void> {
    this.#drawing?.abort();
    const camera = getCesiumWorkerViewport(this.#viewer);
    this.#camera = camera;
    const drawing = new AbortController();
    this.#drawing = drawing;
    if (this.#layers.length === 0) {
      this.#canvas.hidden = true;
      return;
    }
    const start = performance.now();
    try {
      const image = await this.#client.getView({
        layers: this.#layers,
        camera,
        pixelRatio: devicePixelRatio,
        signal: drawing.signal,
      });
      this.#canvas.width = image.width;
      this.#canvas.height = image.height;
      this.#canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(image);
      this.#canvas.hidden = false;
      this.#onDrawn(performance.now() - start);
    } catch (error) {
      if (!drawing.signal.aborted) {
        throw error;
      }
    }
  }
}
