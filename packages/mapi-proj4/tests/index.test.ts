import type { ContainerPoint, Mapi } from "@mapez/mapi";
import { describe, expect, expectTypeOf, it } from "vitest";
import { Proj4Mapi, type Proj4Viewport } from "../src/index.js";

const plateCarree = {
  projection: "+proj=longlat +datum=WGS84 +no_defs",
  bounds: { north: 90, south: -90, east: 180, west: -180 },
  width: 360,
  height: 180,
} as const satisfies Proj4Viewport;

const london = {
  bounds: { north: 51.7, south: 51.3, east: 0.3, west: -0.5 },
  width: 800,
  height: 600,
} as const satisfies Proj4Viewport;

const mercatorY = (lat: number): number => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

const expectPointCloseTo = (actual: ContainerPoint, x: number, y: number): void => {
  expect(actual.x).toBeCloseTo(x, 6);
  expect(actual.y).toBeCloseTo(y, 6);
};

/** A 20° Web Mercator viewport centred on the equator at 180°, 100 px per 20°. */
const pacificMercator = {
  bounds: { north: 10, south: -10, east: -170, west: 170 },
  width: 200,
  height: 100,
} as const satisfies Proj4Viewport;

describe("Proj4Mapi", () => {
  it("implements Mapi", () => {
    expectTypeOf<Proj4Mapi>().toExtend<Mapi>();
    expect(new Proj4Mapi(plateCarree)).toBeInstanceOf(Proj4Mapi);
  });

  it("is constructed from a viewport of lat/lng bounds and pixel size", () => {
    expectTypeOf<ConstructorParameters<typeof Proj4Mapi>>().toEqualTypeOf<[Proj4Viewport]>();
    expectTypeOf<Proj4Viewport>().toEqualTypeOf<{
      readonly bounds: {
        readonly north: number;
        readonly south: number;
        readonly east: number;
        readonly west: number;
      };
      readonly width: number;
      readonly height: number;
      readonly projection?: string;
    }>();
  });

  it("maps the bounds' corners to the container's corners", () => {
    const mapi = new Proj4Mapi(london);

    const northWest = mapi.latLngAltToContainerPoint({ lat: 51.7, lng: -0.5 });
    const southEast = mapi.latLngAltToContainerPoint({ lat: 51.3, lng: 0.3 });

    expect(northWest.x).toBeCloseTo(0, 6);
    expect(northWest.y).toBeCloseTo(0, 6);
    expect(southEast.x).toBeCloseTo(800, 6);
    expect(southEast.y).toBeCloseTo(600, 6);
  });

  it("defaults to Web Mercator (EPSG:3857)", () => {
    const mapi = new Proj4Mapi({
      bounds: { north: 60, south: 0, east: 10, west: -10 },
      width: 200,
      height: 100,
    });

    // Mercator stretches latitudes towards the poles, so 30°N sits below the middle.
    const point = mapi.latLngAltToContainerPoint({ lat: 30, lng: 0 });

    expect(point.x).toBeCloseTo(100, 6);
    expect(point.y).toBeCloseTo(
      (100 * (mercatorY(60) - mercatorY(30))) / (mercatorY(60) - mercatorY(0)),
      6,
    );
  });

  it("grows y downwards as latitude decreases", () => {
    const mapi = new Proj4Mapi(plateCarree);

    expect(mapi.latLngAltToContainerPoint({ lat: 90, lng: -180 })).toEqual({ x: 0, y: 0 });
    expect(mapi.latLngAltToContainerPoint({ lat: -90, lng: 180 })).toEqual({ x: 360, y: 180 });
    expect(mapi.latLngAltToContainerPoint({ lat: 45, lng: 90 })).toEqual({ x: 270, y: 45 });
  });

  it("accepts any proj4 projection definition", () => {
    const mapi = new Proj4Mapi({ ...plateCarree, projection: "EPSG:4326" });

    expect(mapi.latLngAltToContainerPoint({ lat: 10, lng: 20 })).toEqual({ x: 200, y: 80 });
  });

  it("ignores altitude", () => {
    const mapi = new Proj4Mapi(plateCarree);

    expect(mapi.latLngAltToContainerPoint({ lat: 10, lng: 20, alt: 5000 })).toEqual(
      mapi.latLngAltToContainerPoint({ lat: 10, lng: 20 }),
    );
  });

  it("can be passed around as a detached function", () => {
    const { latLngAltToContainerPoint } = new Proj4Mapi(plateCarree);

    expect(latLngAltToContainerPoint({ lat: 45, lng: 90 })).toEqual({ x: 270, y: 45 });
  });

  describe("across the antimeridian", () => {
    const pacific = {
      bounds: { north: 10, south: -10, east: -170, west: 170 },
      width: 200,
      height: 100,
    } as const satisfies Proj4Viewport;

    it("accepts bounds whose west edge is east of their east edge", () => {
      const mapi = new Proj4Mapi(pacific);

      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 10, lng: 170 }), 0, 0);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: -10, lng: -170 }), 200, 100);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 180 }), 100, 50);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: -180 }), 100, 50);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 175 }), 50, 50);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: -175 }), 150, 50);
    });

    it("works in other wrapping projections", () => {
      const mapi = new Proj4Mapi({
        ...plateCarree,
        bounds: { north: 10, south: -10, east: -170, west: 170 },
        width: 20,
        height: 20,
      });

      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: -175 })).toEqual({ x: 15, y: 10 });
    });

    it("works in pseudo-cylindrical projections", () => {
      const mapi = new Proj4Mapi({ ...pacific, projection: "+proj=moll" });

      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 180 }), 100, 50);
    });

    it("handles bounds spanning a projection's seam away from ±180", () => {
      // Centred on 150°E, this projection's seam is at 30°W.
      const mapi = new Proj4Mapi({
        projection: "+proj=merc +lon_0=150",
        bounds: { north: 10, south: -10, east: -20, west: -40 },
        width: 200,
        height: 100,
      });

      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: -30 }), 100, 50);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: -25 }), 150, 50);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: -35 }), 50, 50);
    });

    it("accepts longitudes past ±180", () => {
      const mapi = new Proj4Mapi({
        ...plateCarree,
        bounds: { north: 10, south: -10, east: 190, west: 170 },
        width: 20,
        height: 20,
      });

      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: -175 })).toEqual({ x: 15, y: 10 });
      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 185 })).toEqual({ x: 15, y: 10 });
    });
  });

  describe("choosing the copy of the world closest to the viewport", () => {
    const nearAntimeridian = {
      ...plateCarree,
      bounds: { north: 10, south: -10, east: 180, west: 160 },
      width: 20,
      height: 20,
    } as const satisfies Proj4Viewport;

    it("places a point just past the antimeridian beside the viewport, not across the world", () => {
      const mapi = new Proj4Mapi(nearAntimeridian);

      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: -175 })).toEqual({ x: 25, y: 10 });
    });

    it("places a point on whichever side of the viewport is nearer", () => {
      const mapi = new Proj4Mapi(nearAntimeridian);

      // 20° past its west edge beats 320° past its east edge.
      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 140 })).toEqual({ x: -20, y: 10 });
      // 30° past its east edge (across the antimeridian) beats 310° west of it.
      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: -150 })).toEqual({ x: 50, y: 10 });
    });

    it("chooses the nearest copy in Web Mercator", () => {
      const mapi = new Proj4Mapi({ ...pacificMercator });

      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: -160 }), 300, 50);
      expectPointCloseTo(mapi.latLngAltToContainerPoint({ lat: 0, lng: 160 }), -100, 50);
    });

    it("keeps a point on the viewport's edge rather than moving it a world away", () => {
      const mapi = new Proj4Mapi(plateCarree);

      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: -180 })).toEqual({ x: 0, y: 90 });
      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 180 })).toEqual({ x: 360, y: 90 });
    });

    it("chooses the copy nearest the centre when the viewport shows the world more than once", () => {
      const mapi = new Proj4Mapi({
        ...plateCarree,
        bounds: { north: 90, south: -90, east: 360, west: -360 },
        width: 720,
        height: 180,
      });

      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 90 })).toEqual({ x: 450, y: 90 });
      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: -90 })).toEqual({ x: 270, y: 90 });
    });

    it("does not wrap projections that cannot wrap", () => {
      const mapi = new Proj4Mapi({
        projection: "+proj=lcc +lat_1=33 +lat_2=45 +lon_0=-100",
        bounds: { north: 50, south: 25, east: -65, west: -125 },
        width: 800,
        height: 600,
      });
      const lcc = (lng: number) => mapi.latLngAltToContainerPoint({ lat: 40, lng });

      // Moving west steadily decreases x with no jump of a world's width.
      expect(lcc(-140).x).toBeLessThan(lcc(-125).x);
      expect(lcc(-170).x).toBeLessThan(lcc(-140).x);
    });
  });

  describe("setViewport", () => {
    it("replaces the viewport used by later calls", () => {
      const mapi = new Proj4Mapi(plateCarree);

      mapi.setViewport({ ...plateCarree, width: 720, height: 360 });

      expect(mapi.latLngAltToContainerPoint({ lat: 45, lng: 90 })).toEqual({ x: 540, y: 90 });
    });

    it("leaves the viewport unchanged when the new one is invalid", () => {
      const mapi = new Proj4Mapi(plateCarree);

      expect(() => mapi.setViewport({ ...plateCarree, width: 0 })).toThrow(RangeError);
      expect(mapi.latLngAltToContainerPoint({ lat: 45, lng: 90 })).toEqual({ x: 270, y: 45 });
    });
  });

  describe("validation", () => {
    it.each([
      ["width", { width: 0 }, "width must be a finite number greater than 0, got 0"],
      ["height", { height: -1 }, "height must be a finite number greater than 0, got -1"],
      ["height", { height: Number.NaN }, "height must be a finite number greater than 0, got NaN"],
    ])("throws a RangeError for an invalid %s", (_name, override, message) => {
      expect(() => new Proj4Mapi({ ...plateCarree, ...override })).toThrow(new RangeError(message));
    });

    it("throws a RangeError when north is not greater than south", () => {
      expect(
        () => new Proj4Mapi({ ...plateCarree, bounds: { ...plateCarree.bounds, north: -90 } }),
      ).toThrow(new RangeError("bounds.north (-90) must be greater than bounds.south (-90)"));
    });

    it("throws a RangeError when east equals west", () => {
      expect(
        () => new Proj4Mapi({ ...plateCarree, bounds: { ...plateCarree.bounds, east: -180 } }),
      ).toThrow(new RangeError("bounds.east (-180) must not equal bounds.west (-180)"));
    });

    it("throws a RangeError when bounds cross the antimeridian in a projection that cannot wrap", () => {
      expect(
        () =>
          new Proj4Mapi({
            projection: "+proj=stere +lat_0=90",
            bounds: { north: 80, south: 70, east: -170, west: 170 },
            width: 100,
            height: 100,
          }),
      ).toThrow(
        new RangeError(
          'bounds cross the antimeridian (west 170 > east -170), but projection "+proj=stere +lat_0=90" does not wrap',
        ),
      );
    });

    it("throws a RangeError when the bounds cannot be projected", () => {
      expect(
        () =>
          new Proj4Mapi({
            bounds: { north: 90, south: 0, east: 10, west: -10 },
            width: 100,
            height: 100,
          }),
      ).toThrow(new RangeError("bounds cannot be projected to finite coordinates"));
    });

    it("throws an Error naming an unknown projection", () => {
      expect(() => new Proj4Mapi({ ...plateCarree, projection: "EPSG:999999" })).toThrow(
        new Error('Unknown projection "EPSG:999999"'),
      );
    });
  });
});
