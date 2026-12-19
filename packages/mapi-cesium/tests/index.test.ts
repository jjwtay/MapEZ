import type { Mapi } from "@mapez/mapi";
import { Cartesian2, Cartesian3, type CesiumWidget, type Viewer } from "cesium";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { CesiumMapi, type CesiumViewerLike } from "../src/index.js";

type CartesianToCanvas = CesiumViewerLike["scene"]["cartesianToCanvasCoordinates"];

const stubViewer = (result: Cartesian2 | undefined) => {
  const cartesianToCanvasCoordinates = vi.fn<CartesianToCanvas>(() => result);
  return { viewer: { scene: { cartesianToCanvasCoordinates } }, cartesianToCanvasCoordinates };
};

describe("CesiumMapi", () => {
  it("implements Mapi", () => {
    expectTypeOf<CesiumMapi>().toExtend<Mapi>();
    expect(new CesiumMapi(stubViewer(undefined).viewer)).toBeInstanceOf(CesiumMapi);
  });

  it("is constructed from a Cesium Viewer or CesiumWidget", () => {
    expectTypeOf<Viewer>().toExtend<CesiumViewerLike>();
    expectTypeOf<CesiumWidget>().toExtend<CesiumViewerLike>();
    expectTypeOf<ConstructorParameters<typeof CesiumMapi>>().toEqualTypeOf<[CesiumViewerLike]>();
  });

  it("converts the position to a WGS 84 Cartesian3 including altitude", () => {
    const { viewer, cartesianToCanvasCoordinates } = stubViewer(new Cartesian2(10, 20));
    const mapi = new CesiumMapi(viewer);

    mapi.latLngAltToContainerPoint({ lat: 51.5, lng: -0.12, alt: 250 });

    const [position] = cartesianToCanvasCoordinates.mock.calls[0] ?? [];
    expect(Cartesian3.equalsEpsilon(position, Cartesian3.fromDegrees(-0.12, 51.5, 250), 1e-9)).toBe(
      true,
    );
  });

  it("uses an altitude of 0 when alt is omitted", () => {
    const { viewer, cartesianToCanvasCoordinates } = stubViewer(new Cartesian2(10, 20));
    const mapi = new CesiumMapi(viewer);

    mapi.latLngAltToContainerPoint({ lat: 10, lng: 20 });

    const [position] = cartesianToCanvasCoordinates.mock.calls[0] ?? [];
    expect(Cartesian3.equalsEpsilon(position, Cartesian3.fromDegrees(20, 10, 0), 1e-9)).toBe(true);
  });

  it("returns the canvas coordinates as a plain point", () => {
    const mapi = new CesiumMapi(stubViewer(new Cartesian2(10, 20)).viewer);

    expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 })).toStrictEqual({ x: 10, y: 20 });
  });

  it("can be passed around as a detached function", () => {
    const { latLngAltToContainerPoint } = new CesiumMapi(stubViewer(new Cartesian2(1, 2)).viewer);

    expect(latLngAltToContainerPoint({ lat: 0, lng: 0 })).toStrictEqual({ x: 1, y: 2 });
  });

  it("returns NaN coordinates when the scene cannot project the position", () => {
    const mapi = new CesiumMapi(stubViewer(undefined).viewer);

    expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 })).toStrictEqual({
      x: Number.NaN,
      y: Number.NaN,
    });
  });
});
