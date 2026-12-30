import { describe, expect, expectTypeOf, it } from "vitest";
import { cutArea, cutLines, type MapEdge, type MarkedRings, type Rings } from "../src/index.js";
import {
  box,
  doubleArea,
  edgesOf,
  isIn,
  lengthOf,
  parallel,
  type Position,
  positionsOf,
  reversed,
  ringsOf,
  sorted,
} from "./helpers.js";

const at = (longitude: number): MapEdge => ({ type: "meridian", longitude });

const cut = (rings: readonly (readonly Position[])[], longitude?: number) =>
  cutArea(ringsOf(...rings), longitude === undefined ? undefined : at(longitude));

/** The corners of a ring in any order, to compare rings that start elsewhere. */
const corners = (ring: readonly Position[] | undefined): readonly string[] =>
  sorted([...new Set(ring?.map(([lng, lat]) => `${lng} ${lat}`))]);

const areaOf = (areas: readonly Rings[]): number =>
  areas.flatMap(positionsOf).reduce((sum, ring) => sum + doubleArea(ring) / 2, 0);

/** What GeoJSON (RFC 7946) asks of polygons. */
function expectGeoJson(areas: readonly MarkedRings[], west = -180, east = 180): void {
  for (const area of areas) {
    expect(area.cuts).toHaveLength(area.lngLats.length / 2);
    for (const [i, ring] of positionsOf(area).entries()) {
      expect(ring.length).toBeGreaterThanOrEqual(4);
      expect(ring.at(-1)).toEqual(ring[0]);
      expect(Math.sign(doubleArea(ring))).toBe(i === 0 ? 1 : -1);
      expect(Math.min(...ring.map(([lng]) => lng))).toBeGreaterThanOrEqual(west);
      expect(Math.max(...ring.map(([lng]) => lng))).toBeLessThanOrEqual(east);
    }
  }
}

describe("cutArea", () => {
  it("takes an area and where to cut it", () => {
    expectTypeOf(cutArea).parameters.toEqualTypeOf<[area: Rings, edge?: MapEdge | undefined]>();
    expectTypeOf(cutArea).returns.toEqualTypeOf<readonly MarkedRings[]>();
  });

  it.each([
    ["with longitudes that go on", box(170, 0, 190, 10)],
    ["with longitudes that jump", box(170, 0, -170, 10)],
    ["from the other side", box(-190, 0, -170, 10)],
    ["clockwise", reversed(box(170, 0, 190, 10))],
    ["without its first position again", box(170, 0, 190, 10).slice(0, -1)],
    [
      "with positions on the line",
      [
        [170, 0],
        [180, 0],
        [-170, 0],
        [-170, 10],
        [-180, 10],
        [170, 10],
        [170, 0],
      ] as const,
    ],
  ])("cuts one across 180 degrees in two: %s", (_, ring) => {
    const areas = cut([ring]);
    expectGeoJson(areas);
    expect(sorted(areas.map((area) => corners(positionsOf(area)[0])))).toEqual(
      sorted([corners(box(170, 0, 180, 10)), corners(box(-180, 0, -170, 10))]),
    );
    // The way along 180 degrees is no border, on both sides of it.
    const cuts = areas.map((area) => edgesOf(area, true));
    expect(cuts.map((edges) => edges.length)).toEqual([1, 1]);
    expect(cuts.flat(2).every(([lng]) => Math.abs(lng) === 180)).toBe(true);
  });

  it("closes one that is not cut, turns it counterclockwise and leaves its start", () => {
    const [area, ...others] = cut([
      [
        [8, 47],
        [8, 48],
        [8, 48],
        [9, 48],
      ],
    ]);
    expect(others).toEqual([]);
    expect(area && positionsOf(area)).toEqual([
      [
        [8, 47],
        [9, 48],
        [8, 48],
        [8, 47],
      ],
    ]);
    expect(Array.from(area?.cuts ?? [])).toEqual([0, 0, 0, 0]);
  });

  it("moves one that is all past 180 degrees, and leaves its border at 180", () => {
    const [area] = cut([box(180, 0, 190, 10)]);
    expect(area && positionsOf(area)).toEqual([box(-180, 0, -170, 10)]);
    expect(area && edgesOf(area, true)).toEqual([]);
    const [west] = cut([box(170, 0, 180, 10)]);
    expect(west && positionsOf(west)).toEqual([box(170, 0, 180, 10)]);
  });

  it("does not make a sliver of what is a tiny bit past 180 degrees", () => {
    const areas = cut([box(170, 0, 180.00000000000009, 10)]);
    expect(areas.map(positionsOf)).toEqual([[box(170, 0, 180, 10)]]);
    const across = cut([
      [
        [170, 0],
        [179.99999999999991, 0],
        [190, 0],
        [190, 10],
        [170, 10],
      ],
    ]);
    expect(sorted(across.map((area) => corners(positionsOf(area)[0])))).toEqual(
      sorted([corners(box(170, 0, 180, 10)), corners(box(-180, 0, -170, 10))]),
    );
  });

  it("gives an area for each part of a shape like a C", () => {
    // Its two arms reach over 180 degrees.
    const areas = cut([
      [
        [160, 0],
        [190, 0],
        [190, 10],
        [170, 10],
        [170, 20],
        [190, 20],
        [190, 30],
        [160, 30],
      ],
    ]);
    expectGeoJson(areas);
    expect(areas).toHaveLength(3);
    expect(areaOf(areas)).toBeCloseTo(30 * 30 - 20 * 10, 9);
    const marked = areas.flatMap((area) => edgesOf(area, true));
    expect(marked).toHaveLength(4);
    expect(marked.every(([from, to]) => Math.abs((from?.[1] ?? 0) - (to?.[1] ?? 0)) === 10)).toBe(
      true,
    );
  });

  it("cuts a hole together with its area", () => {
    const areas = cut([box(160, 0, 200, 30), box(170, 10, 190, 20)]);
    expectGeoJson(areas);
    expect(areas).toHaveLength(2);
    expect(areas.map(({ ringEnds }) => ringEnds.length)).toEqual([1, 1]);
    expect(areaOf(areas)).toBeCloseTo(40 * 30 - 20 * 10, 9);
    // On each side, 180 degrees is in the area under the hole and over it.
    expect(areas.map((area) => edgesOf(area, true).length)).toEqual([2, 2]);
  });

  it("leaves a hole that touches 180 degrees out of both sides, with its border there", () => {
    const areas = cut([box(160, 0, 200, 30), box(180, 10, 190, 20)]);
    expectGeoJson(areas);
    expect(areaOf(areas)).toBeCloseTo(40 * 30 - 10 * 10, 9);
    const along = areas
      .flatMap((area) => edgesOf(area, false))
      .filter((edge) => edge.every(([lng]) => Math.abs(lng) === 180));
    expect(along.map((edge) => sorted(edge.map(([, lat]) => lat)))).toEqual([[10, 20]]);
  });

  it("puts each hole that is not cut into the part where it is", () => {
    const [west, east, north] = [
      box(172, 22, 178, 28),
      box(-178, 2, -172, 8),
      box(182, 22, 188, 28),
    ];
    const outline = [
      [160, 0],
      [190, 0],
      [190, 10],
      [170, 10],
      [170, 20],
      [190, 20],
      [190, 30],
      [160, 30],
    ] as const;
    const areas = cut([outline, west, east, north]);
    expectGeoJson(areas);
    const holes = areas.map((area) =>
      positionsOf(area)
        .slice(1)
        .map((hole) => corners(hole)),
    );
    expect(holes).toHaveLength(3);
    expect(holes.every((inOne) => inOne.length === 1)).toBe(true);
    expect(sorted(holes.flat())).toEqual(
      sorted([corners(west), corners(east), corners(box(-178, 22, -172, 28))]),
    );
    expect(areaOf(areas)).toBeCloseTo(30 * 30 - 20 * 10 - 3 * 36, 9);
  });

  it.each([
    ["north", 70, 1],
    ["north, westwards", 70, -1],
    ["south", -70, 1],
    ["south, westwards", -70, -1],
  ])("leads one around a pole along the edge of the map: %s", (_, lat, direction) => {
    const areas = cut([parallel(lat, 17, direction)]);
    expectGeoJson(areas);
    expect(areas).toHaveLength(1);
    expect(areaOf(areas)).toBeCloseTo(360 * 20, 9);
    const cuts = areas.flatMap((area) => edgesOf(area, true));
    // Up, along the pole and down.
    expect(cuts).toHaveLength(3);
    const border = areas.flatMap((area) => edgesOf(area, false)).flat();
    expect(border.every(([, y]) => y === lat)).toBe(true);
  });

  it("leaves the pole out of a ring that has another one in it", () => {
    const areas = cut([parallel(50), parallel(80)]);
    expectGeoJson(areas);
    expect(areas).toHaveLength(1);
    expect(areaOf(areas)).toBeCloseTo(360 * 30, 9);
    expect(areas.flatMap((area) => edgesOf(area, true)).flat()).not.toContainEqual([180, 90]);
  });

  it("marks the way along a pole that a file has", () => {
    const coast = [180, 90, 0, -90].map((lng): Position => [lng, -70]);
    const areas = cut([[[-180, -84], [-180, -90], [180, -90], ...coast]]);
    expectGeoJson(areas);
    const marked = areas.flatMap((area) => edgesOf(area, true));
    expect(marked.map((edge) => edge.map(([, lat]) => lat))).toEqual([[-90, -90]]);
  });

  it.each([
    ["closed", 5],
    ["without its first position again", 4],
  ])("cuts a sector up to a pole: %s", (_, count) => {
    for (const side of [1, -1]) {
      const sector = [
        [170, 80 * side],
        [-170, 80 * side],
        [-170, 90 * side],
        [170, 90 * side],
        [170, 80 * side],
      ] as const;
      const areas = cut([sector.slice(0, count)]);
      expectGeoJson(areas);
      expect(areas).toHaveLength(2);
      expect(areaOf(areas)).toBeCloseTo(20 * 10, 9);
    }
  });

  it.each([
    ["between two parallels", box(-180, -60, 180, 60), 120],
    ["up to a pole", box(-180, 60, 180, 90), 30],
    ["that is all of the earth", box(-180, -90, 180, 90), 180],
  ])("keeps a band around the earth %s", (_, band, height) => {
    for (const ring of [band, reversed(band), band.slice(0, -1)]) {
      for (const longitude of [180, 100]) {
        const areas = cut([ring], longitude);
        expectGeoJson(areas, longitude - 360, longitude);
        expect(areaOf(areas)).toBeCloseTo(360 * height, 6);
      }
    }
  });

  it.each([100, -30, 0])("cuts at %d degrees, and gives longitudes from there on", (longitude) => {
    const east = longitude > 0 ? longitude : longitude + 360;
    const areas = cut([box(longitude - 20, -10, longitude + 30, 10)], longitude);
    expectGeoJson(areas, east - 360, east);
    expect(areas).toHaveLength(2);
    expect(areaOf(areas)).toBeCloseTo(1000, 9);
  });

  it("gives nothing for what has no area", () => {
    expect(cutArea({ lngLats: [], ringEnds: [] })).toEqual([]);
    expect(cut([[]])).toEqual([]);
    expect(
      cut([
        [
          [170, 0],
          [190, 0],
          [170, 0],
        ],
      ]),
    ).toEqual([]);
    const [area] = cut([box(0, 0, 9, 9), [[1, 1]]]);
    expect(area?.ringEnds).toHaveLength(1);
  });

  it("throws for an edge that is no meridian", () => {
    expect(() => cut([box(0, 0, 1, 1)], Number.NaN)).toThrow(RangeError);
  });
});

/** Numbers that are the same each time. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** A ring like a star, or around a pole, with some positions exactly on the edge of the map. */
function star(next: () => number, lng: number, lat: number, size: number): readonly Position[] {
  const count = 9 + Math.floor(next() * 12);
  return Array.from({ length: count }, (_, i): Position => {
    const angle = (2 * Math.PI * (i + 0.8 * next())) / count;
    const radius = size * (0.55 + 0.45 * next());
    const x = lng + 1.7 * radius * Math.cos(angle);
    return [Math.abs(x - 180) < 1.5 ? 180 : x, lat + radius * Math.sin(angle)];
  });
}

describe("a cut area", () => {
  const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

  it.each(seeds)("covers the same places as before, number %d", (seed) => {
    const next = random(seed * 7919);
    const [lng, lat] = [150 + 60 * next(), -40 + 80 * next()];
    const outline = star(next, lng, lat, 40);
    // Inside of the outline, whose radius is never less than 22.
    const hole = star(next, lng, lat, 12);
    const rings = [outline, hole].map((ring) => (next() < 0.5 ? ring : reversed(ring)));
    const longitude = next() < 0.7 ? 180 : 120 + 120 * next();
    const areas = cut(rings, longitude);
    expectGeoJson(areas, longitude - 360, longitude);

    const whole = ringsOf(...rings);
    const wrong: unknown[] = [];
    for (let y = -89.3; y < 90; y += 3.1) {
      for (let x = -179.7; x < 180; x += 3.7) {
        const times = areas.filter((area) => isIn(area, x, y)).length;
        if (times !== (isIn(whole, x, y) ? 1 : 0)) {
          wrong.push({ x, y, times });
        }
      }
    }
    expect(wrong).toEqual([]);

    // All that is not marked is the outline as it was.
    const closed = rings.map((ring) => ring.concat(ring.slice(0, 1)));
    const lines = positionsOf(cutLines(ringsOf(...closed), at(longitude)));
    const outlines = lines.flatMap((line) =>
      line.slice(1).map((to, i) => [line[i] ?? to, to] as const),
    );
    expect(lengthOf(areas.flatMap((area) => edgesOf(area, false)))).toBeCloseTo(
      lengthOf(outlines),
      6,
    );
  });
});
