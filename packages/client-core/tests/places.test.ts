import type { LatLngAlt } from "@mapez/mapi";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  imageAround,
  isSameCrs,
  metersPerUnit,
  pixelAt,
  type PlaceInImage,
  pointIn,
} from "../src/index.js";

describe("pointIn", () => {
  it("takes a place of @mapez/mapi to web mercator and to degrees, x first", () => {
    expectTypeOf(pointIn).parameter(1).toEqualTypeOf<LatLngAlt>();
    const place = { lat: 52, lng: 5, alt: 100 };
    const [x, y] = pointIn("EPSG:3857", place);
    expect(x).toBeCloseTo(556597.4539663679, 6);
    expect(y).toBeCloseTo(6800125.454397305, 6);
    expect(pointIn("EPSG:900913", place)).toEqual([x, y]);
    expect(pointIn("EPSG:4326", place)).toEqual([5, 52]);
    expect(pointIn("CRS:84", place)).toEqual([5, 52]);
  });

  it("ends web mercator where its maps do", () => {
    const [, north] = pointIn("EPSG:3857", { lat: 90, lng: 0 });
    const [, south] = pointIn("EPSG:3857", { lat: -90, lng: 0 });
    expect(north).toBeCloseTo(20037508.342789244, 3);
    expect(south).toBeCloseTo(-20037508.342789244, 3);
  });

  it("says that it does not know others", () => {
    expect(() => pointIn("EPSG:28992", { lat: 52, lng: 5 })).toThrow(/EPSG:28992.*yourself/);
  });
});

describe("isSameCrs", () => {
  it("knows other names of web mercator and of degrees with x first", () => {
    expect(isSameCrs("EPSG:3857", "EPSG:900913")).toBe(true);
    expect(isSameCrs("CRS:84", "EPSG:4326")).toBe(true);
    expect(isSameCrs("EPSG:28992", "EPSG:28992")).toBe(true);
    expect(isSameCrs("EPSG:28992", "EPSG:3857")).toBe(false);
  });

  it("is not for systems without a name", () => {
    expect(isSameCrs(undefined, undefined)).toBe(false);
    expect(isSameCrs(undefined, "")).toBe(false);
  });
});

describe("metersPerUnit", () => {
  it("is the length of a degree for degrees, and else 1", () => {
    expect(metersPerUnit("EPSG:4326")).toBeCloseTo(111319.49079327358, 6);
    expect(metersPerUnit("CRS:84")).toBe(metersPerUnit("EPSG:4326"));
    expect(metersPerUnit("EPSG:3857")).toBe(1);
  });
});

describe("imageAround", () => {
  it("is a small map with the place in the middle of a pixel", () => {
    const image = imageAround({ crs: "EPSG:3857", point: [1000, 2000], resolution: 10 });
    expectTypeOf(image).toExtend<PlaceInImage>();
    expect(image).toEqual({
      crs: "EPSG:3857",
      box: [495, 1495, 1505, 2505],
      width: 101,
      height: 101,
      at: [0.5, 0.5],
    });
    expect(pixelAt(0.5, 101)).toBe(50);
  });
});

describe("pixelAt", () => {
  it("is the pixel that a part of a length is in", () => {
    expect([0, 0.25, 0.999, 1].map((part) => pixelAt(part, 256))).toEqual([0, 64, 255, 255]);
  });

  it("makes up for lost digits", () => {
    expect(pixelAt((206 - 1e-9) / 256, 256)).toBe(206);
  });
});
