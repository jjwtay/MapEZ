import { describe, expect, expectTypeOf, it } from "vitest";
import { aroundPoles, type MarkedRings, unwrapRings } from "../src/index.js";
import { box, edgesOf, isIn, parallel, type Position, positionsOf, ringsOf } from "./helpers.js";

/** The lowest place on the way along the edge of the map. */
const lowest = (rings: MarkedRings | undefined): number =>
  Math.min(...(rings ? edgesOf(rings, true) : []).flat().map(([, lat]) => lat));

function filled(...rings: readonly (readonly Position[])[]): MarkedRings {
  const area = ringsOf(...rings);
  const result = aroundPoles({ ...area, lngLats: unwrapRings(area) });
  if (!result) {
    throw new Error("not around a pole");
  }
  return result;
}

describe("aroundPoles", () => {
  it("leaves out areas that are not around a pole", () => {
    expectTypeOf(aroundPoles).returns.toEqualTypeOf<MarkedRings | undefined>();
    expect(aroundPoles(ringsOf(box(170, 0, 190, 10)))).toBeUndefined();
  });

  it.each([
    ["north", 70, 0, 1],
    ["north, westwards", 70, 0, -1],
    ["north, from another place", 70, 130, 1],
    ["south", -70, 0, 1],
    ["south, westwards", -70, -50, -1],
  ])("has the pole inside: %s", (_, lat, start, direction) => {
    const area = filled(parallel(lat, start, direction));
    for (const lng of [-179, -90, 0, 90, 179]) {
      expect(isIn(area, lng, lat + Math.sign(lat) * 10)).toBe(true);
      expect(isIn(area, lng, lat - Math.sign(lat) * 10)).toBe(false);
    }
  });

  it("goes along the edge of the map, and marks the way there", () => {
    const area = ringsOf(parallel(70));
    const atGreenwich = aroundPoles(area, { edge: 0 });
    const atEdge = filled(parallel(70));
    for (const [rings, edge] of [
      [atGreenwich, 0],
      [atEdge, 180],
    ] as const) {
      const way = rings ? edgesOf(rings, true) : [];
      expect(way.length).toBeGreaterThan(2);
      for (const [lng, lat] of way.flat()) {
        expect(lat).toBeGreaterThanOrEqual(70);
        expect(Math.abs(Math.sin(((lng - edge) * Math.PI) / 360))).toBeLessThan(1e-9);
      }
      const border = rings ? edgesOf(rings, false) : [];
      expect(border.flat().every(([, lat]) => lat === 70)).toBe(true);
    }
  });

  it("asks the map for the latitude where a ring crosses its edge", () => {
    const slope = ringsOf([
      [90, 40],
      [270, 76],
      [360, 60],
      [450, 40],
    ]);
    expect(lowest(aroundPoles(slope))).toBeCloseTo(58, 9);
    expect(lowest(aroundPoles(slope, { latitudeBetween: () => 65 }))).toBe(65);
  });

  it("keeps the other rings", () => {
    const lake = box(10, 75, 20, 80);
    const area = filled(parallel(60), lake);
    expect(area.ringEnds).toHaveLength(2);
    expect(area.cuts).toHaveLength(area.lngLats.length / 2);
    expect(isIn(area, 15, 77)).toBe(false);
    expect(isIn(area, 25, 77)).toBe(true);
    expect(positionsOf(area)[1]?.map(([, lat]) => lat)).toEqual(lake.map(([, lat]) => lat));
  });
});
