// @vitest-environment jsdom
import {
  type Bounds,
  type CRS,
  EPSG3395,
  EPSG3857,
  LatLng,
  LeafletMap,
  type MapOptions,
  Point,
  Polyline,
  type ProjectedCRS,
  WMSTileLayer,
} from "leaflet";
import proj4 from "proj4";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { createProj4CRS, type Proj4CRSOptions, type ProjectedBounds } from "../src/index.js";

const ARCTIC = "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs";
const POLAR_BOUNDS: ProjectedBounds = [
  [-4194304, -4194304],
  [4194304, 4194304],
];
const MERCATOR = "+proj=merc +lon_0=0 +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs";
const WORLD = Math.PI * 6378137;
const WORLD_BOUNDS: ProjectedBounds = [
  [-WORLD, -WORLD],
  [WORLD, WORLD],
];
/** Lambert azimuthal equal area for Europe. The whole earth is a disc, with nothing around it. */
const EUROPE =
  "+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +units=m +no_defs";
const EUROPE_BOUNDS: ProjectedBounds = [
  [1896628, 1095703],
  [7104179, 6882401],
];
const PLACES: readonly (readonly [lat: number, lng: number])[] = [
  [0, 0],
  [48, 9],
  [-33.9, 151.2],
  [71.17, 25.78],
];

const arctic = (options: Partial<Proj4CRSOptions> = {}): typeof ProjectedCRS =>
  createProj4CRS("EPSG:3413", {
    definition: ARCTIC,
    bounds: POLAR_BOUNDS,
    ...options,
  } as Proj4CRSOptions);

const sizeOf = (bounds: Bounds | null): Point => bounds?.getSize() ?? new Point(0, 0);

function expectPoint(actual: Point, expected: { x: number; y: number }, digits = 3): void {
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
}

describe("createProj4CRS", () => {
  it("gives a CRS for the crs option of a map", () => {
    expectTypeOf(createProj4CRS).returns.toEqualTypeOf<typeof ProjectedCRS>();
    expectTypeOf<typeof ProjectedCRS>().toExtend<typeof CRS>();
    expectTypeOf<{ crs: typeof ProjectedCRS }>().toExtend<MapOptions>();
    expect(arctic().code).toBe("EPSG:3413");
  });

  it("takes either bounds or an area, not both and not neither", () => {
    expectTypeOf<{ bounds: ProjectedBounds }>().toExtend<Proj4CRSOptions>();
    expectTypeOf<{ definition: string }>().not.toExtend<Proj4CRSOptions>();
    const area = { west: 0, south: 0, east: 1, north: 1 };
    expect(() => arctic({ area } as Partial<Proj4CRSOptions>)).toThrow(TypeError);
    expect(() => createProj4CRS("EPSG:3857", {} as Proj4CRSOptions)).toThrow(TypeError);
  });

  describe("the same as the CRSs of Leaflet", () => {
    it.each([
      ["EPSG:3857", EPSG3857, {}],
      ["EPSG:3395", EPSG3395, { definition: MERCATOR }],
    ] as const)("%s", (code, builtIn, definition) => {
      const crs = createProj4CRS(code, { ...definition, bounds: WORLD_BOUNDS });
      for (const [lat, lng] of PLACES) {
        const latLng = new LatLng(lat, lng);
        expectPoint(crs.project(latLng), builtIn.project(latLng));
        for (const zoom of [0, 3, 7.5]) {
          const point = builtIn.latLngToPoint(latLng, zoom);
          expectPoint(crs.latLngToPoint(latLng, zoom), point);
          const back = crs.pointToLatLng(point, zoom);
          expect(back.lat).toBeCloseTo(lat, 6);
          expect(back.lng).toBeCloseTo(lng, 6);
        }
      }
      expect(crs.zoom(crs.scale(4.25))).toBeCloseTo(4.25);
      expect(crs.distance(new LatLng(0, 0), new LatLng(1, 1))).toBe(
        builtIn.distance(new LatLng(0, 0), new LatLng(1, 1)),
      );
    });
  });

  describe("a polar projection", () => {
    it("has the pole in the middle", () => {
      expectPoint(arctic().project(new LatLng(90, 0)), { x: 0, y: 0 });
      expectPoint(arctic().latLngToPoint(new LatLng(90, 0), 0), { x: 128, y: 128 });
      expect(arctic().pointToLatLng(new Point(128, 128), 0).lat).toBeCloseTo(90);
    });

    it("puts the two sides of the 180° line at the same place", () => {
      const crs = arctic();
      expectPoint(crs.project(new LatLng(75, 180)), crs.project(new LatLng(75, -180)));
      expectPoint(crs.project(new LatLng(75, 190)), crs.project(new LatLng(75, -170)));
    });
  });

  describe("definition", () => {
    it("is not needed for a code that proj4 knows", () => {
      expect(() => createProj4CRS("EPSG:3857", { bounds: WORLD_BOUNDS })).not.toThrow();
      proj4.defs("TEST:1", MERCATOR);
      const crs = createProj4CRS("TEST:1", { bounds: WORLD_BOUNDS });
      const place = new LatLng(48, 9);
      expectPoint(crs.project(place), EPSG3395.project(place));
    });

    it("does not change what proj4 knows", () => {
      arctic();
      expect(proj4.defs("EPSG:3413")).toBeUndefined();
    });

    it.each([
      "urn:ogc:def:crs:EPSG::3857",
      "urn:ogc:def:crs:EPSG:6.18.3:3857",
      "http://www.opengis.net/def/crs/EPSG/0/3857",
    ])("takes the code out of %s", (name) => {
      expect(createProj4CRS(name, { bounds: WORLD_BOUNDS }).code).toBe("EPSG:3857");
    });

    it("throws an Error that says what to do about an unknown code", () => {
      expect(() => createProj4CRS("EPSG:99999", { bounds: WORLD_BOUNDS })).toThrow(
        /EPSG:99999.*definition/,
      );
      expect(() => arctic({ definition: "+proj=nope" })).toThrow(/EPSG:3413.*\+proj=nope/);
    });
  });

  describe("bounds", () => {
    it("limit the tiles", () => {
      const crs = arctic();
      expect(crs.infinite).toBe(false);
      expectPoint(sizeOf(crs.getProjectedBounds(0)), { x: 256, y: 256 });
      expectPoint(sizeOf(crs.getProjectedBounds(2)), { x: 1024, y: 1024 });
    });

    it("can come from an area in degrees", () => {
      const { min, max } = arctic({
        bounds: undefined,
        area: { west: -180, south: 60, east: 180, north: 90 },
      } as Partial<Proj4CRSOptions>).projection.bounds;
      const reach = proj4(ARCTIC).forward([-45, 60])[1] ?? 0;
      expectPoint(min, { x: reach, y: reach }, -3);
      expectPoint(max, { x: -reach, y: -reach }, -3);
    });

    it("can come from an area across the 180° line", () => {
      const pacific = "+proj=merc +lon_0=180 +datum=WGS84 +units=m +no_defs";
      const { min, max } = createProj4CRS("TEST:pacific", {
        definition: pacific,
        area: { west: 170, south: -10, east: -170, north: 10 },
      }).projection.bounds;
      expect(max.x).toBeCloseTo((WORLD * 10) / 180, 3);
      expect(min.x).toBeCloseTo((-WORLD * 10) / 180, 3);
    });

    it.each([
      [
        [0, 0],
        [0, 10],
      ],
      [
        [10, 0],
        [0, 10],
      ],
      [
        [0, 0],
        [Number.NaN, 10],
      ],
    ] as const)("cannot be %j, %j", (...bounds) => {
      expect(() => arctic({ bounds })).toThrow(RangeError);
    });

    it("cannot come from an area that the projection does not have", () => {
      const area = { west: -180, south: -90, east: 180, north: 90 };
      expect(() => createProj4CRS("EPSG:3857", { area })).toThrow(RangeError);
    });
  });

  describe("zoom levels", () => {
    it("start with the bounds on one tile, and double", () => {
      expect(1 / arctic().scale(0)).toBeCloseTo(32768);
      expect(1 / arctic().scale(5)).toBeCloseTo(1024);
    });

    it("can have resolutions of their own", () => {
      const crs = arctic({ resolutions: [8000, 2000, 1000] });
      expect(1 / crs.scale(0)).toBeCloseTo(8000);
      expect(1 / crs.scale(1)).toBeCloseTo(2000);
      expect(1 / crs.scale(2)).toBeCloseTo(1000);
      expect(1 / crs.scale(3)).toBeCloseTo(500);
    });

    it("double after a single resolution", () => {
      expect(1 / arctic({ resolutions: [8192] }).scale(2)).toBeCloseTo(2048);
    });

    it.each([[[]], [[1, 2]], [[2, 2]], [[2, 0]], [[2, Number.NaN]]])(
      "cannot be %j",
      (resolutions) => {
        expect(() => arctic({ resolutions })).toThrow(RangeError);
      },
    );

    it("can have tiles that start somewhere else than the bounds", () => {
      const crs = arctic({ origin: [-5000000, 6000000], resolutions: [1000] });
      expectPoint(crs.latLngToPoint(new LatLng(90, 0), 0), { x: 5000, y: 6000 });
    });
  });

  describe("off the edge of the earth", () => {
    const europe = createProj4CRS("EPSG:3035", { definition: EUROPE, bounds: EUROPE_BOUNDS });

    it("gives the last place on the way there, where proj4 gives none", () => {
      expect(proj4(EUROPE).inverse([3e7, 3e7])).toEqual([Number.NaN, Number.NaN]);
      const { lat, lng } = europe.unproject(new Point(3e7, 3e7));
      expect(Number.isFinite(lat) && Number.isFinite(lng)).toBe(true);
      const edge = europe.project(new LatLng(lat, lng));
      expect(Math.hypot(edge.x - 4321000, edge.y - 3210000)).toBeGreaterThan(12_000_000);
    });

    const globe = createProj4CRS("TEST:globe", {
      definition: "+proj=ortho +lat_0=40 +lon_0=0 +a=6371000 +b=6371000 +units=m +no_defs",
      bounds: [
        [-6371000, -6371000],
        [6371000, 6371000],
      ],
    });

    it("puts a place that is not on the map at the edge, on the way there", () => {
      const { x, y } = globe.project(new LatLng(10, 170));
      expect(Math.hypot(x, y)).toBeCloseTo(6371000, -1);
    });

    it("has a place for the poles, also where they are infinitely far away", () => {
      const crs = createProj4CRS("EPSG:3857", { bounds: WORLD_BOUNDS });
      const { x, y } = crs.project(new LatLng(90, 0));
      expect(Number.isFinite(x)).toBe(true);
      expect(y).toBeGreaterThan(WORLD);
    });

    it("has a limit for how far away a place is, so that the numbers of its tiles can be counted", () => {
      for (const [lat, lng] of [
        [-90, 0],
        [-89.9999999, 100],
      ] as const) {
        const { x, y } = arctic().latLngToPoint(new LatLng(lat, lng), 24);
        expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(Number.MAX_SAFE_INTEGER);
      }
    });

    it("leaves the rest of the earth where proj4 has it", () => {
      const place = new LatLng(-89, 60);
      const { x, y } = arctic().project(place);
      const [realX = 0, realY = 0] = proj4(ARCTIC).forward([60, -89]);
      expect(x).toBe(realX);
      expect(y).toBe(realY);
    });

    it("needs bounds whose middle is on the earth", () => {
      const bounds = [
        [3e7, 3e7],
        [4e7, 4e7],
      ] as const;
      expect(() => createProj4CRS("EPSG:3035", { definition: EUROPE, bounds })).toThrow(RangeError);
    });
  });

  describe("in a map", () => {
    let map: LeafletMap | undefined;
    afterEach(() => {
      map?.remove();
      map = undefined;
    });

    function show(options: MapOptions): LeafletMap {
      const container = document.createElement("div");
      Object.defineProperties(container, {
        clientWidth: { value: 512 },
        clientHeight: { value: 512 },
      });
      document.body.append(container);
      map = new LeafletMap(container, { zoomAnimation: false, fadeAnimation: false, ...options });
      return map;
    }

    it("asks a WMS server for the boxes of the projection", () => {
      const shown = show({ crs: arctic(), center: [90, 0], zoom: 1 });
      const layer = new WMSTileLayer("https://example.com/wms", {
        layers: "a",
        version: "1.3.0",
      });
      const urls: URL[] = [];
      layer.on("tileloadstart", ({ tile }) => urls.push(new URL((tile as HTMLImageElement).src)));
      layer.addTo(shown);

      expect(new Set(urls.map(({ searchParams }) => searchParams.get("crs")))).toEqual(
        new Set(["EPSG:3413"]),
      );
      const boxes = urls.map(({ searchParams }) =>
        (searchParams.get("bbox") ?? "").split(",").map((side) => Math.round(Number(side)) || 0),
      );
      expect(boxes).toHaveLength(4);
      expect(boxes).toEqual(
        expect.arrayContaining([
          [-4194304, -4194304, 0, 0],
          [-4194304, 0, 0, 4194304],
          [0, -4194304, 4194304, 0],
          [0, 0, 4194304, 4194304],
        ]),
      );
    });

    it("can be panned off the edge of the earth", () => {
      const crs = createProj4CRS("EPSG:3035", { definition: EUROPE, bounds: EUROPE_BOUNDS });
      const shown = show({ crs, center: [52, 10], zoom: 0 });
      expect(() => shown.panBy([5000, 5000], { animate: false })).not.toThrow();
      expect(() => shown.getBounds()).not.toThrow();
    });

    it("draws a line that goes off the map", () => {
      const crs = createProj4CRS("EPSG:3857", { bounds: WORLD_BOUNDS });
      const shown = show({ crs, center: [0, 0], zoom: 1 });
      const line = new Polyline([
        [0, 0],
        [90, 0],
      ]).addTo(shown);
      expect(line.getElement()?.getAttribute("d")).toMatch(/^M[-\d.]+ [-\d.]+L[-\d.]+ [-\d.]+$/);
    });
  });
});
