import type * as Cesium from "cesium";
import { vi } from "vitest";

// Not with an import, since the tests replace the module by one with this widget.
const { Camera, Ellipsoid, GeographicProjection, ImageryLayerCollection, SceneMode } =
  await vi.importActual<typeof Cesium>("cesium");

/** All that were made in a test, in order. */
export const widgets: FakeWidget[] = [];
/** What the next ones throw, as where there is no WebGL. */
export const failure: { error: Error | undefined } = { error: undefined };

/** A widget without WebGL, which jsdom does not have. Its camera and its layers are those of CesiumJS. */
export class FakeWidget {
  readonly element = document.createElement("div");
  readonly canvas = document.createElement("canvas");
  readonly scene;
  #isDestroyed = false;

  constructor(
    readonly container: HTMLElement,
    readonly options: object = {},
  ) {
    this.element.className = "cesium-widget";
    this.element.append(this.canvas);
    container.append(this.element);
    if (failure.error) {
      throw failure.error;
    }
    const imageryLayers = new ImageryLayerCollection();
    let isDestroyed = false;
    const world = {
      canvas: this.canvas,
      drawingBufferWidth: 800,
      drawingBufferHeight: 600,
      mapProjection: new GeographicProjection(),
      ellipsoid: Ellipsoid.WGS84,
      mode: SceneMode.SCENE3D,
      frameState: {},
      screenSpaceCameraController: {},
    };
    this.scene = {
      imageryLayers,
      globe: { imageryLayers } as object | undefined,
      // What a camera needs of a scene, as far as it is used here.
      camera: new Camera(world as unknown as Cesium.Scene),
      requestRender: vi.fn<() => void>(),
      isDestroyed: () => isDestroyed,
      destroy: () => {
        isDestroyed = true;
        this.scene.globe = undefined;
        imageryLayers.destroy();
      },
    };
    widgets.push(this);
  }

  get camera(): Cesium.Camera {
    // That of CesiumJS has no scene any more then.
    if (this.#isDestroyed) {
      throw new TypeError("Cannot read properties of undefined (reading 'camera')");
    }
    return this.scene.camera;
  }

  isDestroyed(): boolean {
    return this.#isDestroyed;
  }

  destroy(): void {
    if (this.#isDestroyed) {
      throw new Error("This object was destroyed");
    }
    this.#isDestroyed = true;
    this.element.remove();
    this.scene.destroy();
  }
}
