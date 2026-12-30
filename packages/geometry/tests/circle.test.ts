import { describe, expect, it } from "vitest";
import { type CircleEdge, cutArea, cutLines, type MarkedRings, type Rings } from "../src/index.js";
import {
  box,
  discOf,
  distance,
  doubleArea,
  edgesOf,
  isIn,
  lengthOf,
  onCircle,
  onDisc,
  onDiscTester,
  parallel,
  type Position,
  positionsOf,
  random,
  reversed,
  ringsOf,
} from "./helpers.js";

const circle = (lng: number, lat: number, radius: number): CircleEdge => ({
  type: "circle",
  center: { lng, lat },
  radius,
});

/** Half of the earth, as from far away over 0, 0. Its edge goes through both poles. */
const HALF = circle(0, 0, 90);

const lines = (edge: CircleEdge, ...all: readonly (readonly Position[])[]) =>
  positionsOf(cutLines(ringsOf(...all), edge));

const areas = (edge: CircleEdge, ...rings: readonly (readonly Position[])[]) =>
  cutArea(ringsOf(...rings), edge);

const middleOf = ({ center }: CircleEdge): Position => [center.lng, center.lat];

/** Places all over the earth, but none that is on a round number. */
const PLACES: readonly Position[] = Array.from({ length: 58 }, (_, row) =>
  Array.from({ length: 98 }, (__, column): Position => [
    -179.713 + column * 3.671,
    -89.37 + row * 3.07,
  ]),
).flat();

/** The places that are not in exactly one of the areas, although they should be, or the other way around. */
function wrongPlaces(
  edge: CircleEdge,
  cut: readonly MarkedRings[],
  isExpected: (place: Position) => boolean,
): readonly unknown[] {
  const center = middleOf(edge);
  const isInPart = cut.map((area) => onDiscTester(discOf(area, center)));
  return PLACES.flatMap((place) => {
    const from = distance(center, place);
    if (Math.abs(from - edge.radius) < 0.1) {
      return [];
    }
    const at = onDisc(center, place);
    const times = isInPart.filter((isInThis) => isInThis(at)).length;
    return times === (from < edge.radius && isExpected(place) ? 1 : 0) ? [] : [{ place, times }];
  });
}

/** Rings are closed, are in the circle, have the area on their left on the map, and marks at its edge. */
function expectOnDisc(edge: CircleEdge, cut: readonly MarkedRings[]): void {
  const center = middleOf(edge);
  for (const area of cut) {
    expect(area.cuts).toHaveLength(area.lngLats.length / 2);
    const all = positionsOf(area).flat();
    expect(Math.max(...all.map((place) => distance(center, place)))).toBeLessThan(
      edge.radius + 1e-5,
    );
    for (const ring of positionsOf(area)) {
      const [first = [0, 0], last = [0, 0]] = [ring[0], ring.at(-1)];
      expect(last[1]).toBe(first[1]);
      expect(Math.abs(Math.sin(((last[0] - first[0]) * Math.PI) / 360))).toBeLessThan(1e-9);
    }
    for (const [i, ring] of positionsOf(discOf(area, center)).entries()) {
      expect(Math.sign(doubleArea([...ring, ...ring.slice(0, 1)]))).toBe(i === 0 ? 1 : -1);
    }
    for (const place of edgesOf(area, true).flat()) {
      expect(distance(center, place)).toBeCloseTo(edge.radius, 5);
    }
  }
}

describe("cutLines at a circle", () => {
  it("keeps what is inside of it", () => {
    const [equator, inside, outside] = [
      [
        [0, 0],
        [100, 0],
        [170, 0],
      ],
      [
        [10, 10],
        [20, 20],
      ],
      [
        [100, 10],
        [120, 20],
      ],
    ] as const;
    const [first, second, ...others] = lines(HALF, equator, inside, outside);
    expect(others).toEqual([]);
    expect(first?.[0]).toEqual([0, 0]);
    expect(first?.[1]?.[0]).toBeCloseTo(90, 5);
    expect(first).toHaveLength(2);
    expect(second).toEqual(inside);
  });

  it("finds a line that crosses the circle between two positions outside", () => {
    const [line, ...others] = lines(circle(0, 0, 30), [
      [-60, 5],
      [60, 5],
    ]);
    expect(others).toEqual([]);
    for (const place of line ?? []) {
      expect(distance([0, 0], place)).toBeCloseTo(30, 5);
    }
    expect(line?.[0]?.[0]).toBeCloseTo(-(line?.[1]?.[0] ?? 0), 5);
  });

  it("finds one that leaves the circle between two positions inside", () => {
    // Along 80 north, where 180 degrees of longitude are the furthest from the middle.
    const edge = circle(0, 60, 35);
    const parts = lines(edge, [
      [100, 80],
      [260, 80],
    ]);
    expect(parts).toHaveLength(2);
    expect(distance([0, 60], parts[0]?.[1] ?? [0, 0])).toBeCloseTo(35, 5);
    expect(distance([0, 60], parts[1]?.[0] ?? [0, 0])).toBeCloseTo(35, 5);
  });

  it.each([20, 45, 110, 200, 290, 340])(
    "finds a line that is hardly in the circle, at its angle of %d degrees",
    (angle) => {
      const edge = circle(0, 55, 20);
      const [x, y] = onCircle(middleOf(edge), 19.9999, angle);
      const [nextX, nextY] = onCircle(middleOf(edge), 19.9999, angle + 0.01);
      const [byX, byY] = [500 * (nextX - x), 500 * (nextY - y)];
      const parts = lines(edge, [
        [x - byX, y - byY],
        [x + 1.1 * byX, y + 1.1 * byY],
      ]);
      expect(parts).toHaveLength(1);
      expect(parts[0]).toHaveLength(2);
      for (const place of parts.flat()) {
        expect(distance(middleOf(edge), place)).toBeCloseTo(20, 5);
      }
    },
  );

  it("finds a short way in and out again on a long line", () => {
    // It gets closer, and 5 degrees further on away again, by a thousandth of a degree.
    const edge = circle(0, 25.00944865635104, 76.43815581794054);
    const parts = lines(edge, [
      [-57.807818557046275, -40.60478359023332],
      [-84.67509037147978, 21.702490673261934],
    ]);
    expect(parts).toHaveLength(1);
    for (const place of parts.flat()) {
      expect(distance(middleOf(edge), place)).toBeCloseTo(edge.radius, 5);
    }
  });

  it("gives longitudes that go on past 180 degrees, around those of the middle", () => {
    const [line] = lines(circle(170, 0, 30), [
      [175, 0],
      [-175, 0],
    ]);
    expect(line).toEqual([
      [175, 0],
      [185, 0],
    ]);
    const [other] = lines(circle(-170, 0, 30), [
      [175, 0],
      [-175, 0],
    ]);
    expect(other).toEqual([
      [-185, 0],
      [-175, 0],
    ]);
  });

  it("does not cut a line that only touches the circle", () => {
    const edge = circle(0, 0, 30);
    const inside = [
      [0, 0],
      [30, 0],
      [0, 10],
    ] as const;
    expect(lines(edge, inside)).toEqual([inside]);
    expect(
      lines(edge, [
        [50, 0],
        [30, 0],
        [50, 10],
      ]),
    ).toEqual([]);
  });
});

describe("cutArea at a circle", () => {
  it("leads an area along the circle, and marks the way", () => {
    const edge = circle(0, 0, 30);
    const cut = areas(edge, box(0, 0, 60, 60));
    expectOnDisc(edge, cut);
    expect(cut).toHaveLength(1);
    expect(wrongPlaces(edge, cut, (place) => isIn(ringsOf(box(0, 0, 60, 60)), ...place))).toEqual(
      [],
    );
    const border = cut.flatMap((area) => edgesOf(area, false));
    expect(lengthOf(border)).toBeCloseTo(60, 5);
    // A quarter of the circle, with a position each degree.
    expect(cut.flatMap((area) => edgesOf(area, true))).toHaveLength(90);
  });

  it("leaves an area that is all inside, and nothing of one that is all outside", () => {
    const [inside] = areas(HALF, box(10, 10, 20, 20), box(12, 12, 14, 14));
    expect(inside && positionsOf(inside)).toEqual([
      box(10, 10, 20, 20),
      reversed(box(12, 12, 14, 14)),
    ]);
    expect(Array.from(inside?.cuts ?? [1])).toEqual(Array.from({ length: 10 }, () => 0));
    expect(areas(HALF, box(120, 10, 130, 20))).toEqual([]);
  });

  it("is all of the circle where an area is around it", () => {
    const edge = circle(10, 50, 5);
    for (const rings of [
      [box(-10, 40, 30, 60)],
      [box(-180, -90, 180, 90)],
      [parallel(20)],
      [parallel(20), box(100, 50, 110, 60)],
    ]) {
      const cut = areas(edge, ...rings);
      expectOnDisc(edge, cut);
      expect(cut).toHaveLength(1);
      expect(cut[0]?.ringEnds).toHaveLength(1);
      expect(cut.flatMap((area) => edgesOf(area, false))).toEqual([]);
      expect(wrongPlaces(edge, cut, () => true)).toEqual([]);
    }
  });

  it("has the holes that are in the circle, and is nothing where a hole is around it", () => {
    const edge = circle(10, 50, 8);
    const lake = box(9, 49, 11, 51);
    const cut = areas(edge, box(-10, 30, 30, 70), lake);
    expectOnDisc(edge, cut);
    expect(cut).toHaveLength(1);
    expect(cut[0]?.ringEnds).toHaveLength(2);
    expect(areas(edge, box(-40, 10, 60, 80), box(-10, 30, 30, 70))).toEqual([]);
  });

  it("does not lead an area around a pole along anything, if the pole is on the map", () => {
    const edge = circle(0, 90, 40);
    for (const direction of [1, -1]) {
      const cut = areas(edge, parallel(70, 20, direction));
      expectOnDisc(edge, cut);
      expect(cut).toHaveLength(1);
      expect(cut.flatMap((area) => edgesOf(area, true))).toEqual([]);
      expect(cut[0]?.lngLats).toHaveLength(2 * 13);
      expect(wrongPlaces(edge, cut, ([, lat]) => lat > 70)).toEqual([]);
    }
  });

  it("can have the circle as its outline, and its own outline as a hole", () => {
    // Everything to the north of 70, on a map around the south pole that ends at 80 north.
    const edge = circle(0, -90, 170);
    const cut = areas(edge, parallel(70));
    expectOnDisc(edge, cut);
    expect(cut).toHaveLength(1);
    const [outline, hole] = cut.flatMap(positionsOf);
    expect(outline?.every(([, lat]) => Math.abs(lat - 80) < 1e-6)).toBe(true);
    expect(hole?.every(([, lat]) => lat === 70)).toBe(true);
    expect(cut.flatMap((area) => edgesOf(area, false))).toHaveLength(12);
  });

  it("gives an area for each part of it that is in the circle", () => {
    const edge = circle(0, 0, 40);
    // Two arms that reach into the circle, and are joined outside of it.
    const outline = [
      [-60, -20],
      [20, -20],
      [20, -10],
      [-50, -10],
      [-50, 10],
      [20, 10],
      [20, 20],
      [-60, 20],
    ] as const;
    const hole = box(0, 13, 5, 17);
    const cut = areas(edge, outline, hole);
    expectOnDisc(edge, cut);
    expect(cut).toHaveLength(2);
    expect(cut.map(({ ringEnds }) => ringEnds.length).reduce((sum, n) => sum + n, 0)).toBe(3);
    const whole = ringsOf(outline, hole);
    expect(wrongPlaces(edge, cut, (place) => isIn(whole, ...place))).toEqual([]);
  });

  it("works where the circle goes through both poles", () => {
    for (const [rings, isExpected] of [
      [[parallel(60)], ([, lat]: Position) => lat > 60],
      [[parallel(-60, 7, -1)], ([, lat]: Position) => lat < -60],
      [[parallel(-20), parallel(-70)], ([, lat]: Position) => lat < -20 && lat > -70],
      [[box(-180, 60, 180, 90)], ([, lat]: Position) => lat > 60],
      [[box(-180, -90, 180, 90)], () => true],
      [
        [
          [
            [80, -30],
            [180, -30],
            [280, -30],
            [280, 40],
            [180, 40],
            [80, 40],
          ],
        ],
        ([lng, lat]: Position) => lat > -30 && lat < 40 && (lng > 80 || lng < -80),
      ],
    ] as const) {
      const cut = areas(HALF, ...rings);
      expectOnDisc(HALF, cut);
      expect(wrongPlaces(HALF, cut, isExpected)).toEqual([]);
    }
  });

  it("can be cut twice at the same circle", () => {
    const edge = circle(20, 40, 25);
    const [once] = areas(edge, box(20, 30, 90, 50));
    const twice = once ? cutArea(once, edge) : [];
    expectOnDisc(edge, twice);
    expect(twice).toHaveLength(1);
    expect(
      wrongPlaces(edge, twice, (place) => isIn(ringsOf(box(20, 30, 90, 50)), ...place)),
    ).toEqual([]);
  });

  it.each([
    [0, 0, 85],
    [10, 50, 5],
    [170, -20, 60],
    [0, 90, 40],
    [30, -90, 85],
    [-100, 35, 70],
  ])("is the same again, if it is all of the circle around %d, %d of %d degrees", (...of) => {
    const edge = circle(...of);
    const center = middleOf(edge);
    const outline = Array.from({ length: 360 }, (_, i) => onCircle(center, edge.radius, i));
    const cut = areas(edge, outline);
    expectOnDisc(edge, cut);
    expect(cut).toHaveLength(1);
    expect(wrongPlaces(edge, cut, () => true)).toEqual([]);
  });

  it("is the same again, if it is all of a circle through both poles", () => {
    const [once] = areas(HALF, box(-180, -90, 180, 90));
    const twice = once ? cutArea(once, HALF) : [];
    expectOnDisc(HALF, twice);
    expect(twice).toHaveLength(1);
    expect(wrongPlaces(HALF, twice, () => true)).toEqual([]);
  });

  it("puts the ring first that is around the area on the map, although it is a hole", () => {
    // From 50 to 70 north, on a map around the south pole that ends at 80 north.
    const edge = circle(0, -90, 170);
    const cut = areas(edge, parallel(50), parallel(70));
    expectOnDisc(edge, cut);
    expect(cut).toHaveLength(1);
    expect(cut.flatMap((area) => edgesOf(area, true))).toEqual([]);
    expect(wrongPlaces(edge, cut, ([, lat]) => lat > 50 && lat < 70)).toEqual([]);
  });

  it.each([
    [0, 0, 0],
    [0, 0, 180],
    [0, 0, Number.NaN],
    [Number.NaN, 0, 90],
    [0, Infinity, 90],
    [0, 91, 90],
  ])("throws for a circle around %d, %d of %d degrees", (lng, lat, radius) => {
    expect(() => areas(circle(lng, lat, radius), box(0, 0, 1, 1))).toThrow(RangeError);
    expect(() => lines(circle(lng, lat, radius), box(0, 0, 1, 1))).toThrow(RangeError);
  });
});

/** A ring like a star. */
function star(next: () => number, lng: number, lat: number, size: number): readonly Position[] {
  const count = 9 + Math.floor(next() * 12);
  return Array.from({ length: count }, (_, i): Position => {
    const angle = (2 * Math.PI * (i + 0.8 * next())) / count;
    const radius = size * (0.55 + 0.45 * next());
    return [lng + 1.7 * radius * Math.cos(angle), lat + radius * Math.sin(angle)];
  });
}

/** A ring around the earth that goes up and down. */
const wavy = (next: () => number, lat: number, size: number): readonly Position[] =>
  Array.from({ length: 18 }, (_, i): Position => [20 * i - 180, lat + size * (next() - 0.5)]);

describe("an area that is cut at a circle", () => {
  const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

  it.each(seeds)("covers the same places as before, number %d", (seed) => {
    const next = random(seed * 6421);
    const isAroundPole = seed % 3 === 0;
    const [lng, lat] = [360 * next() - 180, -40 + 80 * next()];
    const side = next() < 0.5 ? 1 : -1;
    const rings = isAroundPole
      ? [wavy(next, 35 * side, 30), wavy(next, 70 * side, 20)]
      : [star(next, lng, lat, 40), star(next, lng, lat, 12)];
    const edge = circle(
      isAroundPole ? 360 * next() - 180 : lng + 80 * (next() - 0.5),
      Math.max(-90, Math.min(90, 200 * (next() - 0.5))),
      next() < 0.3 ? 90 : 15 + 130 * next(),
    );
    const cut = areas(edge, ...rings.map((ring) => (next() < 0.5 ? ring : reversed(ring))));
    expectOnDisc(edge, cut);

    const pole: Position = [0, 90 * side];
    const isInRing = rings.map((ring) =>
      onDiscTester(
        discOf(ringsOf(ring.concat(ring.slice(0, 1).map(([x, y]) => [x + 360, y]))), pole),
      ),
    );
    const whole = ringsOf(...rings);
    const isExpected = (place: Position): boolean =>
      isAroundPole
        ? isInRing.filter((isInThis) => isInThis(onDisc(pole, place))).length === 1
        : isIn(whole, ...place);
    expect(wrongPlaces(edge, cut, isExpected)).toEqual([]);

    // All that is not marked is the outline as it was.
    const closed: Rings = ringsOf(...rings.map((ring) => ring.concat(ring.slice(0, 1))));
    const outlines = positionsOf(cutLines(closed, edge)).flatMap((line) =>
      line.slice(1).map((to, i) => [line[i] ?? to, to] as const),
    );
    expect(lengthOf(cut.flatMap((area) => edgesOf(area, false)))).toBeCloseTo(
      lengthOf(outlines),
      4,
    );
  });
});
