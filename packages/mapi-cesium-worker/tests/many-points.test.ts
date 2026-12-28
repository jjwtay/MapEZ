import { Cartesian3 } from "cesium";
import { describe, expect, expectTypeOf, it } from "vitest";
import { CesiumWorkerMapi, preparePoints } from "../src/index.js";
import { randomNumbers, randomPlace, randomView } from "./random-views.js";

const random = randomNumbers(3);
const places = Array.from({ length: 500 }, () => randomPlace(random));
const flat = places.flatMap(({ lng, lat, alt }) => [lng, lat, alt]);

describe("preparePoints", () => {
  it("takes any list of numbers, and can be sent to a worker", () => {
    const points = preparePoints(flat);
    expectTypeOf(points).toExtend<Float64Array>();
    expect(points).toHaveLength(flat.length);
    expect(preparePoints(new Float64Array(flat))).toEqual(points);
    expect(structuredClone(points)).toEqual(points);
    expect(preparePoints([])).toHaveLength(0);
  });

  it("throws when the numbers are not in threes", () => {
    expect(() => preparePoints([1, 2, 3, 4])).toThrow(
      new RangeError("lngLatAlts must have three numbers for each point, got 4 numbers"),
    );
  });

  it("throws for an ellipsoid without a size", () => {
    expect(() => preparePoints([], { ellipsoid: { x: 1, y: 0, z: 1 } })).toThrow(
      new RangeError("ellipsoid.y must be a finite number greater than 0, got 0"),
    );
  });
});

describe("projectPoints", () => {
  const points = preparePoints(flat);

  it("has the pixels of each point, for each new viewport", () => {
    const mapi = new CesiumWorkerMapi(randomView(random));
    for (let turn = 0; turn < 20; turn += 1) {
      mapi.setViewport(randomView(random));
      const expected = places.flatMap((place) => {
        const { x, y } = mapi.latLngAltToContainerPoint(place);
        return [x, y];
      });
      expect([...mapi.projectPoints(points)]).toEqual(expected);
    }
  });

  it("writes into the array it is given, which can be longer", () => {
    const mapi = new CesiumWorkerMapi(randomView(random));
    const pixels = new Float32Array(places.length * 2 + 1).fill(-1);
    expect(mapi.projectPoints(points, pixels)).toBe(pixels);
    expect(pixels.subarray(0, -1)).toEqual(new Float32Array(mapi.projectPoints(points)));
    expect(pixels.at(-1)).toBe(-1);
    expectTypeOf(mapi.projectPoints(points, pixels)).toEqualTypeOf(pixels);
  });

  it("throws when the array is too short", () => {
    const mapi = new CesiumWorkerMapi(randomView(random));
    expect(() => mapi.projectPoints(points, new Float64Array(10))).toThrow(
      new RangeError("pixels must have room for 1000 numbers, got 10"),
    );
  });
});

describe("the horizon", () => {
  const position = Cartesian3.fromDegrees(10, 50, 1000);
  const mapi = new CesiumWorkerMapi({ ...randomView(random), position });

  it("hides the ground, and not what is high above it", () => {
    expect(mapi.isBeyondHorizon({ lat: 50.5, lng: 10 })).toBe(false);
    expect(mapi.isBeyondHorizon({ lat: 60, lng: 10 })).toBe(true);
    expect(mapi.isBeyondHorizon({ lat: 60, lng: 10, alt: 200_000 })).toBe(false);
  });

  it("can be asked with a detached function, as can the depth", () => {
    const { isBeyondHorizon, depthOf } = mapi;
    expect([{ lat: 60, lng: 10 }].filter(isBeyondHorizon)).toHaveLength(1);
    expect(depthOf({ lat: 60, lng: 10 })).toBe(mapi.depthOf({ lat: 60, lng: 10 }));
  });
});
