import { describe, expect, expectTypeOf, it } from "vitest";
import {
  Proj4Mapi,
  Proj4Projection,
  type ProjectedShape,
  type ProjectShapeOptions,
} from "../src/index.js";

const WGS84 = "+datum=WGS84";
const AREA = { isArea: true } as const;
const degrees = new Proj4Projection("EPSG:4326");
const mercator = new Proj4Projection("EPSG:3857");

/** Projections that repeat the world. */
const REPEATING = [
  "EPSG:4326",
  "EPSG:3857",
  `+proj=merc +lon_0=150 ${WGS84}`,
  `+proj=mill ${WGS84}`,
  `+proj=moll ${WGS84}`,
  `+proj=moll +lon_0=-100 ${WGS84}`,
  `+proj=robin ${WGS84}`,
  `+proj=sinu ${WGS84}`,
  `+proj=eqearth ${WGS84}`,
  `+proj=eck6 ${WGS84}`,
];

/** A ring around the earth with a position each 10 degrees, at the latitude that `latitude` gives. */
function around(latitude: (lng: number) => number, start = 0, direction = 1): number[] {
  return Array.from({ length: 37 }, (_, i) => {
    const lng = start + direction * i * 10;
    const written = lng - 360 * Math.round(lng / 360);
    return [written, latitude(written)];
  }).flat();
}

const wavy = (lng: number): number => 60 + 12 * Math.sin((3 * lng * Math.PI) / 180);

function shapeOf(
  projection: Proj4Projection,
  lngLats: readonly number[],
  ends?: readonly number[],
): ProjectedShape {
  const shape = projection.projectShape(lngLats, ends, undefined, AREA);
  if (!shape) {
    throw new Error("no shape");
  }
  return shape;
}

/** Whether a pixel is in a shape, with the rule "evenodd", when it is drawn at one placement. */
function isIn(
  { points, ringEnds }: ProjectedShape,
  toPixel: (i: number) => readonly [number, number],
  [px, py]: readonly [number, number],
): boolean {
  let inside = false;
  let start = 0;
  for (const end of Array.from(ringEnds)) {
    for (let i = start, before = end - 1; i < end; before = i, i += 1) {
      const [ax, ay] = toPixel(i);
      const [bx, by] = toPixel(before);
      if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) {
        inside = !inside;
      }
    }
    start = end;
  }
  expect(2 * start).toBe(points.length);
  return inside;
}

/** How often each place is filled on a map of the whole world, where it should not be once or never. */
function wronglyFilled(
  projection: Proj4Projection,
  shape: ProjectedShape,
  isInside: (lat: number, lng: number) => boolean | undefined,
): readonly unknown[] {
  const world = projection.worldWidth ?? 0;
  const middle = projection.unproject({ x: 0, y: 0 })?.lng ?? 0;
  const top = projection.project({ lat: 85, lng: middle }).y;
  const mapi = new Proj4Mapi({
    // One and a half worlds, so that some places are seen twice.
    projectedBounds: [-0.75 * world, -top, 0.75 * world, top],
    width: 1500,
    height: 1000,
    projection,
  });
  const placements = mapi.placementsOf(shape.bounds);
  const wrong: unknown[] = [];
  for (let lat = -84; lat <= 84; lat += 4) {
    for (let lng = -179; lng < 180; lng += 6) {
      const expected = isInside(lat, lng);
      if (expected === undefined) {
        continue;
      }
      const { x, y } = mapi.latLngAltToContainerPoint({ lat, lng });
      const times = placements.filter(({ scaleX, offsetX, scaleY, offsetY }) =>
        isIn(
          shape,
          (i) => [
            (shape.points[2 * i] ?? 0) * scaleX + offsetX,
            (shape.points[2 * i + 1] ?? 0) * scaleY + offsetY,
          ],
          [x, y],
        ),
      ).length;
      if (times !== (expected ? 1 : 0)) {
        wrong.push({ lat, lng, times });
      }
    }
  }
  return wrong;
}

/** Whether a place is on the side of the pole, or `undefined` close to the ring. */
const beyond =
  (latitude: (lng: number) => number, side = 1) =>
  (lat: number, lng: number): boolean | undefined => {
    const over = side * (lat - latitude(lng));
    return Math.abs(over) < 2 ? undefined : over > 0;
  };

describe("an area around a pole", () => {
  it("is filled up to the pole on a map that repeats the world", () => {
    expectTypeOf<ProjectShapeOptions>().toEqualTypeOf<{ readonly isArea?: boolean }>();
    const north = shapeOf(degrees, [0, 70, 90, 70, 180, 70, -90, 70, 0, 70]);
    const [west, south, east, top] = north.bounds;
    expect(east - west).toBeCloseTo(360, 6);
    expect([south, top]).toEqual([70, 90]);
    const antarctic = shapeOf(degrees, [0, -70, 90, -70, 180, -70, -90, -70, 0, -70]);
    expect(antarctic.bounds[1]).toBe(-90);
    expect(antarctic.bounds[3]).toBe(-70);
  });

  describe.each(REPEATING)("in %s", (definition) => {
    const projection = new Proj4Projection(definition);

    it.each([
      ["eastwards", 0, 1],
      ["westwards", 0, -1],
      ["from the 180° line", 180, 1],
      ["from the 180° line westwards", 180, -1],
      ["from another place", -70, 1],
    ])("covers each place in it once, %s", (_, start, direction) => {
      const north = shapeOf(projection, around(wavy, start, direction));
      expect(wronglyFilled(projection, north, beyond(wavy))).toEqual([]);
      const south = shapeOf(
        projection,
        around((lng) => -wavy(lng), start, direction),
      );
      const isSouth = beyond((lng) => -wavy(lng), -1);
      expect(wronglyFilled(projection, south, isSouth)).toEqual([]);
    });

    it("does not need its first position again at the end", () => {
      const shape = shapeOf(projection, around(wavy, 40).slice(0, -2));
      expect(wronglyFilled(projection, shape, beyond(wavy))).toEqual([]);
    });

    it("can have a hole around the pole, and one that is not", () => {
      const cap = around((lng) => wavy(lng) + 14, 120, -1);
      const lake = [-80, 66, -60, 66, -60, 70, -80, 70, -80, 66];
      const outline = around(() => 45, -30);
      const ends = [37, 74, 79];
      const shape = shapeOf(projection, [...outline, ...cap, ...lake], ends);
      expect(Array.from(shape.ringEnds)).toHaveLength(3);
      expect(
        wronglyFilled(projection, shape, (lat, lng) => {
          if (Math.abs(lng + 70) < 14 && lat > 60 && lat < 76) {
            const isInLake = Math.abs(lng + 70) < 9 && lat > 67 && lat < 69;
            return isInLake ? false : undefined;
          }
          const [isPast45, isInCap] = [
            beyond(() => 45)(lat, lng),
            beyond((l) => wavy(l) + 14)(lat, lng),
          ];
          return isPast45 === undefined || isInCap === undefined ? undefined : isPast45 && !isInCap;
        }),
      ).toEqual([]);
    });
  });

  it("can cross the edge of the map more than once", () => {
    // To 200 degrees at 60 north, back to 160 at 70, and on at 76.
    const turning = [
      0, 60, 90, 60, 170, 60, -160, 60, -160, 70, 160, 70, 160, 76, -160, 76, -90, 76,
    ];
    const shape = shapeOf(degrees, [...turning, 0, 60]);
    const wrong = wronglyFilled(degrees, shape, (lat, lng) => {
      const east = lng < 0 ? lng + 360 : lng;
      if (lat < 58) return false;
      if (lat > 78) return true;
      // The strip between 60 and 70 north is in the area up to 200 degrees, and that above it is not.
      if (east > 165 && east < 195 && lat > 61 && lat < 69) return true;
      if (east > 165 && east < 195 && lat > 71 && lat < 75) return false;
      return undefined;
    });
    expect(wrong).toEqual([]);
  });

  it("has straight edges where the ring has them, also at the edge of the map", () => {
    const shape = shapeOf(mercator, [90, 40, -90, 76, 0, 60, 90, 40]);
    const line = mercator.projectShape([90, 40, 270, 76]);
    const [bottom = 0, top = 0] = [line?.bounds[1], line?.bounds[3]];
    const ys = Array.from({ length: shape.points.length / 2 }, (_, i) => [
      (shape.points[2 * i] ?? 0) + shape.bounds[0],
      (shape.points[2 * i + 1] ?? 0) + shape.bounds[1],
    ]);
    const atEdge = ys.filter(([x = 0]) => Math.abs(x - shape.bounds[0]) < 10).map(([, y = 0]) => y);
    expect(Math.min(...atEdge)).toBeCloseTo((bottom + top) / 2, -1);
  });
});

describe("an area that touches a pole", () => {
  it("is as wide as it is across the 180° line too", () => {
    const sector = [170, 80, -170, 80, -170, 90, 170, 90, 170, 80];
    const [west, , east] = shapeOf(degrees, sector).bounds;
    expect(east - west).toBeCloseTo(20, 6);
    const [left, , right] = shapeOf(mercator, sector).bounds;
    expect((right - left) / (mercator.worldWidth ?? 0)).toBeCloseTo(20 / 360, 6);
  });

  it("can be a band around the earth, with corners at the edge of the map only", () => {
    const [west, south, east, north] = shapeOf(
      degrees,
      [-180, 60, 180, 60, 180, 90, -180, 90, -180, 60],
    ).bounds;
    expect([west, east, north]).toEqual([-180, 180, 90]);
    expect(south).toBeCloseTo(60, 9);
  });

  it("can have the pole on its outline, also where that is infinitely far away", () => {
    const ring = [0, 70, 90, 70, 180, 90, -90, 70, 0, 70];
    const { points, bounds } = shapeOf(mercator, ring);
    expect(points.every(Number.isFinite)).toBe(true);
    expect((bounds[2] - bounds[0]) / (mercator.worldWidth ?? 0)).toBeCloseTo(1, 6);
  });
});

describe("what stays as it is", () => {
  const parallel = around(() => 70);

  it("a line around the earth", () => {
    const line = degrees.projectShape(parallel);
    expect(line?.bounds).toEqual([0, 70, 360, 70]);
    expect(line?.points).toHaveLength(parallel.length);
    expect(Array.from(line?.ringEnds ?? [])).toEqual([37]);
  });

  it("an area that has the way along the pole, or is not around it", () => {
    for (const ring of [
      [...parallel.slice(0, -2), 360, 70, 360, 90, 0, 90, 0, 70],
      [170, 60, -170, 60, -170, 65, 170, 65, 170, 60],
      [0, 90, 0, 60, 90, 60, 0, 90],
    ]) {
      expect(degrees.projectShape(ring, undefined, undefined, AREA)).toEqual(
        degrees.projectShape(ring),
      );
    }
  });

  it("an area in a projection that does not repeat the world", () => {
    const arctic = new Proj4Projection("EPSG:5041");
    const shape = arctic.projectShape(parallel, undefined, undefined, AREA);
    expect(shape).toEqual(arctic.projectShape(parallel));
    expect(shape?.points).toHaveLength(parallel.length);
  });
});

describe("the array for the points", () => {
  const ring = around(() => 70);

  it("is used if the way along the pole fits into it", () => {
    const out = new Float32Array(400);
    const shape = degrees.projectShape(ring, undefined, out, AREA);
    expect(shape?.points).toBe(out);
    const end = shape?.ringEnds[0] ?? 0;
    expect(end).toBeGreaterThan(37);
    expect(out.subarray(0, 2 * end)).toEqual(shapeOf(degrees, ring).points);
  });

  it("cannot be too short for it", () => {
    const out = new Float32Array(ring.length);
    expect(() => degrees.projectShape(ring, undefined, out, AREA)).toThrow(RangeError);
  });
});
