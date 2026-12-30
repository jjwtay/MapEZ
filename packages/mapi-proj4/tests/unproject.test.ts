import type { ContainerPoint, LatLngAlt } from "@mapez/mapi";
import { describe, expect, expectTypeOf, it } from "vitest";
import { Proj4Projection, type UnprojectOptions } from "../src/index.js";

const WGS84 = "+datum=WGS84 +units=m";
const MERCATOR = new Proj4Projection("EPSG:3857");
const WORLD = MERCATOR.worldWidth ?? 0;

/** Those that map-worker starts with. */
const BASELINE = [
  `+proj=merc +lon_0=0 +k=1 +x_0=0 +y_0=0 ${WGS84}`,
  "EPSG:3857",
  "EPSG:4326",
  "EPSG:5041",
  "EPSG:5042",
];

const WHOLE_EARTH = [
  ...BASELINE,
  `+proj=merc +lon_0=150 ${WGS84}`,
  `+proj=eqc +lat_ts=30 ${WGS84}`,
  `+proj=cea +lat_ts=30 ${WGS84}`,
  `+proj=mill ${WGS84}`,
  `+proj=moll ${WGS84}`,
  `+proj=robin ${WGS84}`,
  `+proj=sinu ${WGS84}`,
  `+proj=eqearth ${WGS84}`,
  `+proj=eck6 ${WGS84}`,
  `+proj=moll +lon_0=20 +pm=ferro ${WGS84}`,
  `+proj=stere +lat_0=0 +lon_0=0 ${WGS84}`,
  `+proj=laea +lat_0=0 +lon_0=0 ${WGS84}`,
  "+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +units=m",
  `+proj=aeqd +lat_0=90 +lon_0=0 ${WGS84}`,
  `+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 ${WGS84}`,
  `+proj=aea +lat_1=29.5 +lat_2=45.5 +lat_0=37.5 +lon_0=-96 ${WGS84}`,
  `+proj=eqdc +lat_1=20 +lat_2=60 +lon_0=0 ${WGS84}`,
];

/** Degrees between two places, along the parallel and the meridian. */
function apart(a: LatLngAlt, b: LatLngAlt): number {
  const turn = Math.abs(((((a.lng - b.lng) % 360) + 540) % 360) - 180);
  return Math.max(turn * Math.cos((b.lat * Math.PI) / 180), Math.abs(a.lat - b.lat));
}

/** Places all over the earth, with the poles and both sides of the 180° line. */
function places(): readonly LatLngAlt[] {
  const all: LatLngAlt[] = [];
  for (let lat = -90; lat <= 90; lat += 7.5) {
    for (let lng = -180; lng <= 180; lng += 7.5) {
      all.push({ lat, lng });
    }
  }
  return all;
}

/** The places that the projection has a point for, with the points. */
function projected(projection: Proj4Projection) {
  return places().flatMap((place) => {
    const point = projection.project(place);
    return Math.hypot(point.x, point.y) < 1e9 ? [{ place, point }] : [];
  });
}

describe("Proj4Projection.unproject", () => {
  it("gives the place of a point, or undefined", () => {
    expectTypeOf(MERCATOR.unproject).parameters.toEqualTypeOf<[ContainerPoint]>();
    expectTypeOf(MERCATOR.unproject).returns.toEqualTypeOf<LatLngAlt | undefined>();
    const place = new Proj4Projection("EPSG:5041").unproject({ x: 2_000_000, y: 1_000_000 });
    expect(place?.lng).toBeCloseTo(0, 9);
    expect(place?.lat).toBeCloseTo(81.0106633, 6);
  });

  it.each(WHOLE_EARTH)("finds every place again that %s projects", (definition) => {
    const projection = new Proj4Projection(definition);
    const all = projected(projection);
    expect(all.length).toBeGreaterThan(1000);
    const lost = all.filter(({ place, point }) => {
      const found = projection.unproject(point);
      return found === undefined || apart(found, place) > 1e-4 || Math.abs(found.lng) > 180;
    });
    expect(lost).toEqual([]);
  });

  it.each([3, 6, 9, 12, 15])("finds places of UTM zone 32 at %s degrees east", (lng) => {
    const projection = new Proj4Projection(`+proj=utm +zone=32 ${WGS84}`);
    for (let lat = -80; lat <= 84; lat += 1) {
      const found = projection.unproject(projection.project({ lat, lng }));
      expect(found && apart(found, { lat, lng })).toBeLessThan(1e-9);
    }
  });

  it.each(["ortho +lat_0=0", "ortho +lat_0=40", "geos +h=35785831", "gnom +lat_0=90"])(
    "finds places on the visible side of %s",
    (name) => {
      const projection = new Proj4Projection(`+proj=${name} +lon_0=0 ${WGS84}`);
      for (const place of [
        { lat: 50, lng: 0 },
        { lat: 35, lng: -20 },
        { lat: 20, lng: 45 },
      ]) {
        const found = projection.unproject(projection.project(place));
        expect(found && apart(found, place)).toBeLessThan(1e-6);
      }
    },
  );

  it.each([
    ["moll", 1.768e7, 8.659e6],
    ["robin", 1.667e7, 8.163e6],
    ["sinu", 1.964e7, 9.618e6],
    ["eqearth", 1.69e7, 8.277e6],
    ["eck6", 1.7e7, 8.2e6],
    ["vandg", 1.9e7, 1.9e7],
    ["ortho +lat_0=0", 6e6, 6e6],
    ["geos +h=35785831", 5.4e6, 5.4e6],
    ["laea +lat_0=0", 1.2e7, 1.2e7],
    ["aeqd +lat_0=90", 4e7, 0],
    ["aeqd +lat_0=90", 1e8, 1e8],
  ])("knows that a point beside the map of %s is nowhere", (name, x, y) => {
    const projection = new Proj4Projection(`+proj=${name} +lon_0=0 ${WGS84}`);
    expect(projection.unproject({ x, y })).toBeUndefined();
  });

  it("knows no latitude past a pole", () => {
    const degrees = new Proj4Projection("EPSG:4326");
    expect(degrees.unproject({ x: 10, y: 90 })).toEqual({ lat: 90, lng: 10 });
    expect(degrees.unproject({ x: 10, y: 90.001 })).toBeUndefined();
    expect(degrees.unproject({ x: 10, y: -144 })).toBeUndefined();
  });

  it.each([
    [Number.NaN, 0],
    [0, Infinity],
    [-Infinity, Number.NaN],
  ])("does not throw for %s, %s", (x, y) => {
    expect(MERCATOR.unproject({ x, y })).toBeUndefined();
  });

  it.each([-3, -1, 1, 2, 5])("keeps longitudes within 180 degrees, %s worlds away", (worlds) => {
    for (const lng of [-170, -10, 0, 90, 170]) {
      const x = (lng / 360 + worlds) * WORLD;
      expect(MERCATOR.unproject({ x, y: 0 })?.lng).toBeCloseTo(lng, 8);
      const degrees = new Proj4Projection("EPSG:4326").unproject({ x: lng + worlds * 360, y: 0 });
      expect(degrees?.lng).toBeCloseTo(lng, 8);
    }
    const pacific = new Proj4Projection(`+proj=merc +lon_0=150 ${WGS84}`);
    const { x } = pacific.project({ lat: 0, lng: -100 });
    const width = pacific.worldWidth ?? 0;
    expect(pacific.unproject({ x: x + worlds * width, y: 0 })?.lng).toBeCloseTo(-100, 8);
  });

  it("keeps the edge of the world on its side, also when it was rounded", () => {
    for (const side of [-1, 1]) {
      for (const rounding of [-1e-3, 0, 1e-3]) {
        const found = MERCATOR.unproject({ x: side * (WORLD / 2 + rounding), y: 0 });
        expect(found?.lng).toBeCloseTo(side * 180, 6);
      }
    }
  });

  describe.each(["merc", "eqc", "mill", "cea", "moll", "robin", "sinu", "eqearth", "eck6"])(
    "at the edges of %s",
    (name) => {
      describe.each([0, 10, 150, 180, -10, -96, -180])("with %s in the middle", (lng0) => {
        const projection = new Proj4Projection(`+proj=${name} +lon_0=${lng0} ${WGS84}`);
        const { x: middle } = projection.project({ lat: 0, lng: lng0 });
        const world = projection.worldWidth ?? 0;
        // The edge is a curve in some of them, so it depends on the latitude.
        const edges = [-80, -45, 0, 30, 60].flatMap((lat) => {
          const { x, y } = projection.project({ lat, lng: lng0 + 90 });
          return [-1, 1].map((side) => ({ lat, side, x: middle + side * 2 * (x - middle), y }));
        });

        it("finds the same place at both, in each copy of the world", () => {
          for (const { lat, x, y } of edges) {
            for (const worlds of [0, -1, 2]) {
              const point = { x: x + worlds * world, y };
              const found = projection.unproject(point);
              expect(found && apart(found, { lat, lng: lng0 + 180 })).toBeLessThan(1e-4);
              const [lng = Number.NaN] = projection.unprojectPositions([point.x, point.y]);
              expect(lng).toBe(found?.lng);
            }
          }
        });

        it("still finds nothing beside the map", () => {
          // Without a gap, the next copy of the world begins there.
          const beside = edges
            .map(({ side, x, y }) => ({ side, x, y, gap: world - 2 * Math.abs(x - middle) }))
            .filter(({ gap }) => gap > 4000)
            .flatMap(({ side, x, y, gap }) => [
              { x: x + side * 1000, y },
              { x: x + (side * gap) / 2, y },
            ]);
          expect(beside.filter((point) => projection.unproject(point) !== undefined)).toEqual([]);
          expect(beside).toHaveLength(["merc", "eqc", "mill", "cea"].includes(name) ? 0 : 16);
        });
      });
    },
  );

  it("reads the WKT of a shapefile, in feet and with another prime meridian", () => {
    const california = new Proj4Projection(
      'PROJCS["NAD_1983_StatePlane_California_III_FIPS_0403_Feet",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Lambert_Conformal_Conic"],PARAMETER["False_Easting",6561666.666666666],PARAMETER["False_Northing",1640416.666666667],PARAMETER["Central_Meridian",-120.5],PARAMETER["Standard_Parallel_1",37.06666666666667],PARAMETER["Standard_Parallel_2",38.43333333333333],PARAMETER["Latitude_Of_Origin",36.5],UNIT["Foot_US",0.3048006096012192]]',
    );
    const place = { lat: 37.5, lng: -122 };
    const inFeet = california.unproject({ x: 6126548.244163956, y: 2008012.8124281042 });
    expect(inFeet && apart(inFeet, place)).toBeLessThan(1e-9);
    const paris = new Proj4Projection("+proj=longlat +datum=WGS84 +pm=paris");
    const inParis = paris.unproject(paris.project({ lat: 10, lng: 179 }));
    expect(inParis?.lng).toBeCloseTo(179, 9);
  });

  it("goes back through a datum shift", () => {
    const projection = new Proj4Projection(
      "+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy +towgs84=446.448,-125.157,542.06,0.1502,0.247,0.8421,-20.4894 +units=m",
    );
    const london = { lat: 51.5, lng: -0.12 };
    const found = projection.unproject(projection.project(london));
    expect(found && apart(found, london)).toBeLessThan(1e-7);
  });
});

describe("Proj4Projection.unprojectPositions", () => {
  const mollweide = new Proj4Projection(`+proj=moll +lon_0=0 ${WGS84}`);
  const beside = [1.768e7, 8.659e6] as const;

  it("gives longitudes and latitudes, and NaN pairs for nowhere", () => {
    expectTypeOf(mollweide.unprojectPositions).parameters.toEqualTypeOf<
      [
        points: ArrayLike<number>,
        out?: Float64Array | undefined,
        options?: UnprojectOptions | undefined,
      ]
    >();
    const { x, y } = mollweide.project({ lat: 40, lng: -100 });
    const found = mollweide.unprojectPositions([x, y, ...beside, Number.NaN, 0, 0, 0]);
    expect(found).toBeInstanceOf(Float64Array);
    expect(found).toHaveLength(8);
    expect(found[0]).toBeCloseTo(-100, 9);
    expect(found[1]).toBeCloseTo(40, 9);
    expect([...found.subarray(2, 6)]).toEqual([Number.NaN, Number.NaN, Number.NaN, Number.NaN]);
    expect([...found.subarray(6)].map(Math.abs)).toEqual([0, 0]);
  });

  it("writes into an array, which can be that of the points", () => {
    const points = Float64Array.of(WORLD / 4, 0, WORLD / 8, 0);
    const out = new Float64Array(4);
    expect(MERCATOR.unprojectPositions(points, out)).toBe(out);
    expect(MERCATOR.unprojectPositions(points, points)).toBe(points);
    expect([...points]).toEqual([...out]);
    expect(points[0]).toBeCloseTo(90, 9);
    expect(points[2]).toBeCloseTo(45, 9);
  });

  it.each(WHOLE_EARTH)("gives the same as unproject for %s", (definition) => {
    const projection = new Proj4Projection(definition);
    const points = projected(projection).map(({ point }) => point);
    const flat = points.flatMap(({ x, y }) => [x, y]);
    const one = points.map((point) => projection.unproject(point) ?? { lat: NaN, lng: NaN });
    const expected = one.flatMap(({ lat, lng }) => [lng, lat]);
    expect([...projection.unprojectPositions(flat)]).toEqual(expected);
    // Without the check, places that are on the map stay the same.
    const unchecked = projection.unprojectPositions(flat, undefined, { check: false });
    expect([...unchecked]).toEqual(expected);
  });

  it("can leave out the check, but never gives a latitude past a pole", () => {
    const unchecked = mollweide.unprojectPositions([...beside, Infinity, 0], undefined, {
      check: false,
    });
    expect(unchecked[0]).toBeCloseTo(180, 6);
    expect([...unchecked.subarray(2)]).toEqual([Number.NaN, Number.NaN]);
    const degrees = new Proj4Projection("EPSG:4326");
    const past = degrees.unprojectPositions([10, 144], undefined, { check: false });
    expect([...past]).toEqual([Number.NaN, Number.NaN]);
  });
});
