import { describe, expect, expectTypeOf, it } from "vitest";
import { cutLines, type MapEdge, type RingArrays, type Rings } from "../src/index.js";
import { box, type Position, positionsOf, ringsOf } from "./helpers.js";

const cut = (lines: readonly (readonly Position[])[], longitude?: number) =>
  positionsOf(
    cutLines(
      ringsOf(...lines),
      longitude === undefined ? undefined : { type: "meridian", longitude },
    ),
  );

describe("cutLines", () => {
  it("takes lines and where to cut them", () => {
    expectTypeOf(cutLines).parameters.toEqualTypeOf<[lines: Rings, edge?: MapEdge | undefined]>();
    expectTypeOf(cutLines).returns.toEqualTypeOf<RingArrays>();
    expectTypeOf<MapEdge>().toEqualTypeOf<
      | { readonly type: "meridian"; readonly longitude: number }
      | {
          readonly type: "circle";
          readonly center: { readonly lng: number; readonly lat: number };
          readonly radius: number;
        }
    >();
  });

  it("cuts a line at 180 degrees, where it is not said otherwise", () => {
    const line = [
      [170, 0],
      [-170, 10],
      [-160, 10],
    ] as const;
    expect(cut([line])).toEqual([
      [
        [170, 0],
        [180, 5],
      ],
      [
        [-180, 5],
        [-170, 10],
        [-160, 10],
      ],
    ]);
  });

  it("cuts one that goes on past 180 degrees in the same way, and as often as it crosses it", () => {
    const line = [
      [170, 0],
      [190, 10],
      [170, 20],
    ] as const;
    expect(cut([line])).toEqual([
      [
        [170, 0],
        [180, 5],
      ],
      [
        [-180, 5],
        [-170, 10],
        [-180, 15],
      ],
      [
        [180, 15],
        [170, 20],
      ],
    ]);
  });

  it("does not cut one that is not there", () => {
    const [line, other] = [
      [
        [-100, 0],
        [0, 5],
        [100, 0],
      ],
      [
        [8, 47],
        [9, 48],
      ],
    ] as const;
    expect(cut([line, other])).toEqual([line, other]);
  });

  it("moves one that is all past 180 degrees", () => {
    const line = [
      [185, 0],
      [190, 5],
    ] as const;
    expect(cut([line])).toEqual([
      [
        [-175, 0],
        [-170, 5],
      ],
    ]);
  });

  it.each([
    [180, 180],
    [-180, -180],
  ])("keeps one along %d degrees on its side", (lng, expected) => {
    const line = [
      [lng, 0],
      [lng, 5],
    ] as const;
    expect(cut([line])).toEqual([line.map(([, lat]) => [expected, lat])]);
  });

  it("goes along 180 degrees on the side that the line comes from, or else on that where it goes", () => {
    const line = [
      [170, 0],
      [180, 0],
      [180, 5],
      [-170, 5],
    ] as const;
    expect(cut([line])).toEqual([
      [
        [170, 0],
        [180, 0],
        [180, 5],
      ],
      [
        [-180, 5],
        [-170, 5],
      ],
    ]);
    expect(cut([line.slice(1)])).toEqual([
      [
        [-180, 0],
        [-180, 5],
        [-170, 5],
      ],
    ]);
  });

  it("only touches 180 degrees without a cut", () => {
    const line = [
      [170, 0],
      [180, 5],
      [170, 10],
    ] as const;
    expect(cut([line])).toEqual([line]);
  });

  it("takes a tiny bit beside 180 degrees for the line itself, as Natural Earth has it", () => {
    const line = [
      [170, 0],
      [180.00000000000009, 5],
      [170, 10],
    ] as const;
    expect(cut([line])[0]?.[1]).toEqual([180, 5]);
    expect(cut([line])).toHaveLength(1);
  });

  it.each([
    [100, [-260, 100]],
    [-30, [-30, 330]],
    [330, [-30, 330]],
    [-180, [-180, 180]],
    [0, [0, 360]],
  ])("cuts at %d degrees too, and gives longitudes from there on", (longitude, [west, east]) => {
    const around = Array.from({ length: 13 }, (_, i) => [-180 + 30 * i + 7, 20] as const);
    const parts = cut([around], longitude);
    const lngs = parts.flat().map(([lng]) => lng);
    expect(parts).toHaveLength(2);
    expect(Math.min(...lngs)).toBe(west);
    expect(Math.max(...lngs)).toBe(east);
  });

  it("gives the outline of an area without the cut", () => {
    const lengths = cut([box(170, 0, 190, 10)]).map((line) => line.length);
    expect(lengths.reduce((sum, length) => sum + length - 1, 0)).toBe(6);
  });

  it("leaves out what is no line", () => {
    expect(cut([[], [[5, 5]]])).toEqual([]);
  });

  it.each([Number.NaN, Infinity])("throws for an edge at %d", (longitude) => {
    expect(() => cut([box(0, 0, 1, 1)], longitude)).toThrow(RangeError);
  });
});
