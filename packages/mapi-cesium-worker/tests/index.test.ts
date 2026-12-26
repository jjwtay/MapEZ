import type { ContainerPoint, Mapi } from "@mapez/mapi";
import {
  Cartesian3,
  Cartographic,
  OrthographicFrustum,
  PerspectiveFrustum,
  type CesiumWidget,
  type Viewer,
} from "cesium";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  CesiumWorkerMapi,
  getCesiumWorkerViewport,
  type CesiumWorkerMapiOptions,
  type CesiumWorkerViewerLike,
  type CesiumWorkerViewport,
} from "../src/index.js";

const toCartesian = ({ x, y, z }: { x: number; y: number; z: number }): Cartesian3 =>
  new Cartesian3(x, y, z);

const ALTITUDE = 1_000_000;
const FOV = Math.PI / 3;

/** A camera 1000 km above (0°, 0°) looking straight down, north up. */
const cameraAbove = (overrides: Partial<CesiumWorkerViewport> = {}): CesiumWorkerViewport => {
  const position = Cartesian3.fromDegrees(0, 0, ALTITUDE);
  return {
    position: { x: position.x, y: position.y, z: position.z },
    direction: { x: -1, y: 0, z: 0 },
    up: { x: 0, y: 0, z: 1 },
    right: { x: 0, y: 1, z: 0 },
    fov: FOV,
    near: 1,
    far: 5e8,
    width: 800,
    height: 400,
    ...overrides,
  };
};

/** The world position `distance` metres in front of the camera, offset along up/right. */
const inFront = (
  viewport: CesiumWorkerViewport,
  distance: number,
  rightOffset: number,
  upOffset: number,
) => {
  const { position: p, direction: d, up: u, right: r } = viewport;
  const world = new Cartesian3(
    p.x + d.x * distance + r.x * rightOffset + u.x * upOffset,
    p.y + d.y * distance + r.y * rightOffset + u.y * upOffset,
    p.z + d.z * distance + r.z * rightOffset + u.z * upOffset,
  );
  const { latitude, longitude, height } = Cartographic.fromCartesian(world);
  return {
    lat: (latitude * 180) / Math.PI,
    lng: (longitude * 180) / Math.PI,
    alt: height,
  };
};

const expectPointCloseTo = (actual: ContainerPoint, x: number, y: number): void => {
  expect(actual.x).toBeCloseTo(x, 4);
  expect(actual.y).toBeCloseTo(y, 4);
};

describe("CesiumWorkerMapi", () => {
  it("implements Mapi", () => {
    expectTypeOf<CesiumWorkerMapi>().toExtend<Mapi>();
    expect(new CesiumWorkerMapi(cameraAbove())).toBeInstanceOf(CesiumWorkerMapi);
  });

  it("is constructed from a serializable viewport", () => {
    expectTypeOf<ConstructorParameters<typeof CesiumWorkerMapi>>().toEqualTypeOf<
      [viewport: CesiumWorkerViewport, options?: CesiumWorkerMapiOptions | undefined]
    >();
    const viewport = cameraAbove();
    expect(structuredClone(viewport)).toStrictEqual(viewport);
  });

  it("projects the point the camera looks at to the centre of the container", () => {
    const mapi = new CesiumWorkerMapi(cameraAbove());

    expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 }), 400, 200);
  });

  it("puts east to the right and north up for a north-up camera", () => {
    const mapi = new CesiumWorkerMapi(cameraAbove());

    const east = mapi.latLngAltToContainerPoint({ lat: 0, lng: 1 });
    const north = mapi.latLngAltToContainerPoint({ lat: 1, lng: 0 });

    expect(east.x).toBeGreaterThan(400);
    expect(east.y).toBeCloseTo(200, 4);
    expect(north.x).toBeCloseTo(400, 4);
    expect(north.y).toBeLessThan(200);
  });

  it("applies fov to the wider dimension of a landscape container", () => {
    const viewport = cameraAbove({ width: 800, height: 400 });
    const mapi = new CesiumWorkerMapi(viewport);
    const halfWidth = Math.tan(FOV / 2) * 1000;
    const halfHeight = halfWidth / 2;

    expectPointCloseTo(
      mapi.latLngAltToContainerPoint(inFront(viewport, 1000, halfWidth, 0)),
      800,
      200,
    );
    expectPointCloseTo(
      mapi.latLngAltToContainerPoint(inFront(viewport, 1000, -halfWidth, halfHeight)),
      0,
      0,
    );
  });

  it("applies fov to the taller dimension of a portrait container", () => {
    const viewport = cameraAbove({ width: 300, height: 600 });
    const mapi = new CesiumWorkerMapi(viewport);
    const halfHeight = Math.tan(FOV / 2) * 1000;

    expectPointCloseTo(
      mapi.latLngAltToContainerPoint(inFront(viewport, 1000, halfHeight / 2, -halfHeight)),
      300,
      600,
    );
  });

  it("returns NaN coordinates for positions behind the camera", () => {
    const viewport = cameraAbove();
    const mapi = new CesiumWorkerMapi(viewport);

    expect(mapi.latLngAltToContainerPoint(inFront(viewport, -1000, 0, 0))).toStrictEqual({
      x: Number.NaN,
      y: Number.NaN,
    });
  });

  it("can be passed around as a detached function", () => {
    const { latLngAltToContainerPoint } = new CesiumWorkerMapi(cameraAbove());

    expectPointCloseTo(latLngAltToContainerPoint({ lat: 0, lng: 0 }), 400, 200);
  });

  describe("setViewport", () => {
    it("replaces the viewport used by later calls", () => {
      const mapi = new CesiumWorkerMapi(cameraAbove());

      mapi.setViewport(cameraAbove({ width: 1000, height: 500 }));

      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 }), 500, 250);
    });

    it("leaves the viewport unchanged when the new one is invalid", () => {
      const mapi = new CesiumWorkerMapi(cameraAbove());

      expect(() => mapi.setViewport(cameraAbove({ width: 0 }))).toThrow(RangeError);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 }), 400, 200);
    });
  });

  describe("validation", () => {
    it.each([
      [{ width: 0 }, "width must be a finite number greater than 0, got 0"],
      [{ height: Number.NaN }, "height must be a finite number greater than 0, got NaN"],
      [{ near: 0 }, "near must be a finite number greater than 0, got 0"],
      [{ fov: 0 }, "fov must be greater than 0 and less than π, got 0"],
      [{ fov: Math.PI }, `fov must be greater than 0 and less than π, got ${Math.PI}`],
      [{ near: 10, far: 10 }, "far (10) must be greater than near (10)"],
    ])("throws a RangeError for %o", (override, message) => {
      expect(() => new CesiumWorkerMapi(cameraAbove(override))).toThrow(new RangeError(message));
    });
  });
});

const stubViewer = (frustum: PerspectiveFrustum | OrthographicFrustum) => ({
  scene: {
    camera: {
      positionWC: new Cartesian3(1, 2, 3),
      directionWC: new Cartesian3(4, 5, 6),
      upWC: new Cartesian3(7, 8, 9),
      rightWC: new Cartesian3(10, 11, 12),
      frustum,
    },
    canvas: { clientWidth: 640, clientHeight: 480 },
  },
});

describe("getCesiumWorkerViewport", () => {
  it("accepts a Cesium Viewer or CesiumWidget", () => {
    expectTypeOf<Viewer>().toExtend<CesiumWorkerViewerLike>();
    expectTypeOf<CesiumWidget>().toExtend<CesiumWorkerViewerLike>();
  });

  it("reads the camera and canvas size into plain, cloneable data", () => {
    const viewer = stubViewer(new PerspectiveFrustum({ fov: 1, near: 2, far: 3 }));

    const viewport = getCesiumWorkerViewport(viewer);

    expect(viewport).toStrictEqual({
      position: { x: 1, y: 2, z: 3 },
      direction: { x: 4, y: 5, z: 6 },
      up: { x: 7, y: 8, z: 9 },
      right: { x: 10, y: 11, z: 12 },
      fov: 1,
      near: 2,
      far: 3,
      width: 640,
      height: 480,
    });
    expect(structuredClone(viewport)).toStrictEqual(viewport);
  });

  it("round-trips to the same projection as the original camera", () => {
    const viewport = cameraAbove();
    const viewer = {
      scene: {
        camera: {
          positionWC: toCartesian(viewport.position),
          directionWC: toCartesian(viewport.direction),
          upWC: toCartesian(viewport.up),
          rightWC: toCartesian(viewport.right),
          frustum: new PerspectiveFrustum({ fov: FOV, near: 1, far: 5e8 }),
        },
        canvas: { clientWidth: 800, clientHeight: 400 },
      },
    };

    const mapi = new CesiumWorkerMapi(getCesiumWorkerViewport(viewer));

    expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 }), 400, 200);
  });

  it("throws for a camera without a perspective frustum", () => {
    expect(() => getCesiumWorkerViewport(stubViewer(new OrthographicFrustum()))).toThrow(
      new Error("CesiumWorkerMapi requires a camera with a PerspectiveFrustum"),
    );
  });
});
