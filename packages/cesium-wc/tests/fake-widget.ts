import type * as Cesium from "cesium";
import { vi } from "vitest";

// Not with an import, since the tests replace the module by one with this widget.
const {
  Camera,
  Cartesian3,
  Cartographic,
  Ellipsoid,
  EllipsoidTerrainProvider,
  Event: CesiumEvent,
  GeographicProjection,
  ImageryLayerCollection,
  Math: CesiumMath,
  OrthographicOffCenterFrustum,
  PrimitiveCollection,
  SceneMode,
} = await vi.importActual<typeof Cesium>("cesium");

/** All that were made in a test, in order. */
export const widgets: FakeWidget[] = [];
/** What the next ones throw, as where there is no WebGL. */
export const failure: { error: Error | undefined } = { error: undefined };

interface FakeGlobe {
  readonly pick: ReturnType<typeof vi.fn<() => Cesium.Cartesian3 | undefined>>;
  /** How high the ground is that is loaded. */
  readonly getHeight: ReturnType<typeof vi.fn<(place: Cesium.Cartographic) => number | undefined>>;
  readonly tileLoadProgressEvent: Cesium.Event;
  terrainProvider: Cesium.TerrainProvider;
  maximumScreenSpaceError: number;
}

type FlatPlace = readonly [lng: number, lat: number];

/** How a camera looks at a flat map. */
interface Flat {
  readonly frustum: Cesium.Camera["frustum"];
  readonly height: number;
  readonly pitch: number;
}

/** A widget without WebGL, which jsdom does not have. Its camera and its layers are those of CesiumJS. */
export class FakeWidget {
  readonly element = document.createElement("div");
  readonly canvas = document.createElement("canvas");
  readonly scene;
  readonly creditDisplay = {
    /** The credits that are shown, as HTML. */
    shown: new Set<Cesium.Credit>(),
    addStaticCredit(credit: Cesium.Credit): void {
      this.shown.add(credit);
    },
    removeStaticCredit(credit: Cesium.Credit): void {
      this.shown.delete(credit);
    },
  };
  #isDestroyed = false;
  /** What a camera has as its scene. */
  #world: object;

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
    const mapProjection: Cesium.MapProjection = new GeographicProjection();
    const world = (this.#world = {
      canvas: this.canvas,
      drawingBufferWidth: 800,
      drawingBufferHeight: 600,
      pixelRatio: 1,
      mapProjection,
      ellipsoid: Ellipsoid.WGS84,
      mode: SceneMode.SCENE3D,
      frameState: {},
      screenSpaceCameraController: {},
    });
    this.scene = {
      imageryLayers,
      /** Billboards and what else is in the scene. */
      primitives: new PrimitiveCollection(),
      ellipsoid: Ellipsoid.WGS84,
      frameState: { mode: SceneMode.SCENE3D as Cesium.SceneMode },
      /** For things that stand on the ground. */
      updateHeight: vi.fn<() => () => void>(() => () => {}),
      getHeight: vi.fn<() => number | undefined>(),
      drawingBufferWidth: 800,
      drawingBufferHeight: 600,
      mode: SceneMode.SCENE3D as Cesium.SceneMode,
      canvas: this.canvas,
      mapProjection,
      /** After each frame. */
      postRender: new CesiumEvent(),
      globe: {
        imageryLayers,
        getHeight: vi.fn<(place: Cesium.Cartographic) => number | undefined>(),
        tileLoadProgressEvent: new CesiumEvent(),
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
  lookAt(lat: number, lng: number, height = 100_000, pitch = -90, heading = 0): void {
    this.camera.setView({
      destination: Cartesian3.fromDegrees(lng, lat, height),
      orientation: {
        heading: CesiumMath.toRadians(heading),
        pitch: CesiumMath.toRadians(pitch),
        roll: 0,
      },
    });
  }

  /** Makes the scene a flat map that shows so many meters around a place. */
  flatten(projection: Cesium.MapProjection, place: FlatPlace, width: number): void {
    const [right, top] = [width / 2, (width / 2) * (600 / 800)];
    const frustum = new OrthographicOffCenterFrustum({
      left: -right,
      right,
      bottom: -top,
      top,
      near: 1,
      far: 5e8,
    });
    this.#changeTo(SceneMode.SCENE2D, projection, place, { frustum, height: 1e7, pitch: -90 });
  }

  /** Makes the scene a flat map that is seen from the side, with the camera above a place. */
  tilt(projection: Cesium.MapProjection, place: FlatPlace, height: number): void {
    const { frustum } = this.camera;
    this.#changeTo(SceneMode.COLUMBUS_VIEW, projection, place, { frustum, height, pitch: -45 });
  }

  #changeTo(
    mode: Cesium.SceneMode,
    mapProjection: Cesium.MapProjection,
    [lng, lat]: FlatPlace,
    { frustum, height, pitch }: Flat,
  ): void {
    const camera = new Camera({
      ...this.#world,
      mapProjection,
      mode,
    } as unknown as Cesium.Scene);
    const angle = CesiumMath.toRadians(pitch);
    camera.frustum = frustum;
    camera.position = mapProjection.project(Cartographic.fromDegrees(lng, lat));
    camera.position.z = height;
    camera.direction = new Cartesian3(0, Math.cos(angle), Math.sin(angle));
    camera.up = new Cartesian3(0, -Math.sin(angle), Math.cos(angle));
    camera.right = new Cartesian3(1, 0, 0);
    Reflect.set(camera, "_mode", mode);
    Reflect.set(camera, "_modeChanged", true);
    Object.assign(this.scene, { camera, mapProjection, mode });
  }

  /** Draws a frame, which tells those who draw over the globe. */
  render(): void {
    this.scene.postRender.raiseEvent();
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
