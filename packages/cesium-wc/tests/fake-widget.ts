import type * as Cesium from "cesium";
import { vi } from "vitest";

// Not with an import, since the tests replace the module by one with this widget.
const {
  Camera,
  Cartesian3,
  Ellipsoid,
  EllipsoidTerrainProvider,
  GeographicProjection,
  ImageryLayerCollection,
  Math: CesiumMath,
  SceneMode,
} = await vi.importActual<typeof Cesium>("cesium");

/** All that were made in a test, in order. */
export const widgets: FakeWidget[] = [];
/** What the next ones throw, as where there is no WebGL. */
export const failure: { error: Error | undefined } = { error: undefined };

interface FakeGlobe {
  readonly pick: () => Cesium.Cartesian3 | undefined;
  terrainProvider: Cesium.TerrainProvider;
  maximumScreenSpaceError: number;
}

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
    Object.defineProperties(this.canvas, {
      clientWidth: { value: 800 },
      clientHeight: { value: 600 },
    });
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
      pixelRatio: 1,
      mapProjection: new GeographicProjection(),
      ellipsoid: Ellipsoid.WGS84,
      mode: SceneMode.SCENE3D,
      frameState: {},
      screenSpaceCameraController: {},
    };
    this.scene = {
      imageryLayers,
      drawingBufferWidth: 800,
      drawingBufferHeight: 600,
      mode: SceneMode.SCENE3D as Cesium.SceneMode,
      canvas: this.canvas,
      globe: {
        imageryLayers,
        /** As where the ground is not loaded yet. */
        pick: vi.fn<() => Cesium.Cartesian3 | undefined>(),
        terrainProvider: new EllipsoidTerrainProvider(),
        maximumScreenSpaceError: 2,
      } as FakeGlobe | undefined,
      /** What is drawn in the scene at a pixel, such as an entity. */
      pick: vi.fn<(at: Cesium.Cartesian2) => unknown>(),
      cartesianToCanvasCoordinates:
        vi.fn<(position: Cesium.Cartesian3) => Cesium.Cartesian2 | undefined>(),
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

  /** Looks straight down, by default from so high that the pixels are almost flat on the ground. */
  lookAt(lat: number, lng: number, height = 100_000): void {
    this.camera.setView({
      destination: Cartesian3.fromDegrees(lng, lat, height),
      orientation: { heading: 0, pitch: -CesiumMath.PI_OVER_TWO, roll: 0 },
    });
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
    // That of CesiumJS has none any more either.
    Reflect.deleteProperty(this, "scene");
  }
}
