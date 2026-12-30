import { describe, expect, expectTypeOf, it } from "vitest";
import { type Rings, unwrapRings } from "../src/index.js";
import { box, positionsOf, ringsOf } from "./helpers.js";

const longitudes = (rings: Rings): readonly (readonly number[])[] =>
  positionsOf({ ...rings, lngLats: unwrapRings(rings) }).map((ring) => ring.map(([lng]) => lng));

describe("unwrapRings", () => {
  it("takes rings and gives their positions", () => {
    expectTypeOf(unwrapRings).parameters.toEqualTypeOf<
      [rings: Rings, out?: Float64Array | undefined]
    >();
    expectTypeOf(unwrapRings).returns.toEqualTypeOf<Float64Array>();
    expect(Array.from(unwrapRings(ringsOf(box(8, 47, 9, 48))))).toEqual(box(8, 47, 9, 48).flat());
  });

  it.each([
    ["eastwards", [170, -170, -150], [170, 190, 210]],
    ["westwards", [-170, 170, 150], [-170, -190, -210]],
    ["when they went on before", [170, 190, 210], [170, 190, 210]],
    ["over the line and back", [170, -175, 175], [170, 185, 175]],
    ["all around the earth", [0, 120, -120, 0], [0, 120, 240, 360]],
  ])("lets longitudes go on past 180 degrees %s", (_, given, expected) => {
    const line = given.map((lng) => [lng, 10] as const);
    expect(longitudes(ringsOf(line))).toEqual([expected]);
  });

  it("takes a step along a pole as it is written", () => {
    const antarctica = [
      [180, -84],
      [180, -90],
      [-180, -90],
      [-180, -84],
    ] as const;
    expect(longitudes(ringsOf(antarctica))).toEqual([[180, 180, -180, -180]]);
  });

  it("takes the short way along a pole where a ring would go around the earth otherwise", () => {
    const sector = [
      [170, 80],
      [-170, 80],
      [-170, 90],
      [170, 90],
      [170, 80],
    ] as const;
    expect(longitudes(ringsOf(sector))).toEqual([[170, 190, 190, 170, 170]]);
    // The rest of the earth, which only comes back to its start by the way that is written.
    const others = [
      [-170, 80],
      [0, 80],
      [170, 80],
      [170, 90],
      [-170, 90],
      [-170, 80],
    ] as const;
    expect(longitudes(ringsOf(others))).toEqual([[-170, 0, 170, 170, -170, -170]]);
    // Nobody knows for a line.
    expect(longitudes(ringsOf(sector.slice(0, -1)))).toEqual([[170, 190, 190, 530]]);
    const own = Float64Array.from(sector.flat());
    unwrapRings({ lngLats: own, ringEnds: [5] }, own);
    expect(Array.from(own)).toEqual([170, 80, 190, 80, 190, 90, 170, 90, 170, 80]);
  });

  it("takes a ring with corners at one meridian only as it is written, since it is a band around the earth", () => {
    expect(longitudes(ringsOf(box(-180, -60, 180, 60)))).toEqual([[-180, 180, 180, -180, -180]]);
    expect(longitudes(ringsOf(box(0, 60, 360, 90)))).toEqual([[0, 360, 360, 0, 0]]);
    // One that is really at a meridian, and a line that only changes its side.
    const [slit, line] = [box(-180, 0, -180, 5), box(-180, 0, 180, 5).slice(0, 2)];
    expect(longitudes(ringsOf(slit))).toEqual([[-180, -180, -180, -180, -180]]);
    expect(longitudes(ringsOf(line))).toEqual([[-180, -180]]);
  });

  it("puts a hole where its outline is", () => {
    const area = ringsOf(box(170, 0, 190, 10), box(-178, 2, -172, 8));
    expect(longitudes(area)[1]).toEqual([182, 188, 188, 182, 182]);
  });

  it("writes into an array of yours, which can be longer and can be that of the positions", () => {
    const own = Float64Array.of(170, 0, -170, 1, 7, 7);
    const rings = { lngLats: own, ringEnds: [2] };
    expect(unwrapRings(rings, own)).toBe(own);
    expect(Array.from(own)).toEqual([170, 0, 190, 1, 7, 7]);
  });

  it("has nothing for no rings", () => {
    expect(unwrapRings({ lngLats: [], ringEnds: [] })).toHaveLength(0);
  });
});
