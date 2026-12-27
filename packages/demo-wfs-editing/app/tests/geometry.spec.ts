import type { WfsFeature } from "@map-worker/wfs";
import { describe, expect, it } from "vitest";
import { cornersIn, hasCorner, moveCorner, toLatLngs } from "../src/geometry.js";

type Geometry = NonNullable<WfsFeature["geometry"]>;

const square: Geometry = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [0, 0],
    ],
  ],
};
/** Has the right side of the square as its left side. */
const neighbour: Geometry = {
  type: "MultiPolygon",
  coordinates: [
    [
      [
        [2, 0],
        [4, 0],
        [4, 2],
        [2, 2],
        [2, 0],
      ],
    ],
  ],
};

describe("cornersIn", () => {
  it("gives each corner in a box once, though a ring ends where it begins", () => {
    expect(cornersIn(square, [-1, -1, 5, 5])).toEqual([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]);
    expect(cornersIn(neighbour, [3, -1, 5, 1])).toEqual([[4, 0]]);
  });

  it("gives the place of a point", () => {
    expect(cornersIn({ type: "Point", coordinates: [1, 2] }, [0, 0, 3, 3])).toEqual([[1, 2]]);
  });
});

describe("moveCorner", () => {
  it("moves the begin and the end of a ring together", () => {
    expect(moveCorner(square, [0, 0], [-1, -1])).toEqual({
      type: "Polygon",
      coordinates: [
        [
          [-1, -1],
          [2, 0],
          [2, 2],
          [0, 2],
          [-1, -1],
        ],
      ],
    });
  });

  it("keeps two shapes together that share a corner", () => {
    for (const shape of [square, neighbour]) {
      expect(hasCorner(shape, [2, 2])).toBe(true);
      const moved = moveCorner(shape, [2, 2], [2.5, 3]);
      expect(hasCorner(moved, [2, 2])).toBe(false);
      expect(hasCorner(moved, [2.5, 3])).toBe(true);
    }
    expect(hasCorner(neighbour, [0, 0])).toBe(false);
  });

  it("does not change the shape that it is given", () => {
    const before = structuredClone(square);
    moveCorner(square, [0, 0], [9, 9]);
    expect(square).toEqual(before);
  });
});

describe("toLatLngs", () => {
  it("puts the latitude first, as Leaflet has it, for each ring", () => {
    expect(toLatLngs([[[[4, 52]], [[5, 53]]]])).toEqual([[[[52, 4]], [[53, 5]]]]);
  });
});
