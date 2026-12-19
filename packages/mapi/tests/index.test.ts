import { describe, expectTypeOf, it } from "vitest";
import type { ContainerPoint, LatLngAlt, Mapi } from "../src/index.js";

describe("LatLngAlt", () => {
  it("requires lat and lng and allows an optional alt", () => {
    expectTypeOf<LatLngAlt>().toEqualTypeOf<{
      readonly lat: number;
      readonly lng: number;
      readonly alt?: number;
    }>();
    expectTypeOf({ lat: 1, lng: 2 }).toExtend<LatLngAlt>();
    expectTypeOf({ lat: 1, lng: 2, alt: 3 }).toExtend<LatLngAlt>();
    expectTypeOf({ lat: 1 }).not.toExtend<LatLngAlt>();
  });
});

describe("ContainerPoint", () => {
  it("has readonly x and y", () => {
    expectTypeOf<ContainerPoint>().toEqualTypeOf<{
      readonly x: number;
      readonly y: number;
    }>();
  });
});

describe("Mapi", () => {
  it("exposes latLngAltToContainerPoint(LatLngAlt) => ContainerPoint", () => {
    expectTypeOf<Mapi["latLngAltToContainerPoint"]>().toEqualTypeOf<
      (latLngAlt: LatLngAlt) => ContainerPoint
    >();
  });

  it("is satisfied by any structurally compatible object", () => {
    const fake: Mapi = {
      latLngAltToContainerPoint: ({ lat, lng }) => ({ x: lng, y: lat }),
    };
    expectTypeOf(
      fake.latLngAltToContainerPoint({ lat: 1, lng: 2 }),
    ).toEqualTypeOf<ContainerPoint>();
  });
});
