import type { CesiumWidget, ImageryLayer, Viewer } from "cesium";
import type { JSX, Ref } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { MapElement, TileLayerElement } from "../src/index.js";
import type { CesiumElementProps, CesiumElements } from "../src/react.js";

type Tags = JSX.IntrinsicElements;

describe("the types of the tags in React", () => {
  it("has every element", () => {
    expectTypeOf<Extract<keyof Tags, `cesium-${string}`>>().toEqualTypeOf<
      "cesium-map" | "cesium-tile-layer"
    >();
    expectTypeOf<Tags["cesium-map"]>().toEqualTypeOf<CesiumElements["cesium-map"]>();
  });

  it("takes options as properties, all optional", () => {
    expectTypeOf<{}>().toExtend<Tags["cesium-map"]>();
    expectTypeOf<{ position: [number, number]; height: number; viewer: Viewer }>().toExtend<
      Tags["cesium-map"]
    >();
    expectTypeOf<Tags["cesium-tile-layer"]["maxZoom"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Tags["cesium-tile-layer"]["opacity"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<{ position: string }>().not.toExtend<Tags["cesium-map"]>();
    expectTypeOf<Tags["cesium-map"]>().not.toHaveProperty("cesium");
  });

  it("takes what React gives every tag", () => {
    expectTypeOf<Tags["cesium-tile-layer"]["ref"]>().toEqualTypeOf<
      Ref<TileLayerElement> | undefined
    >();
    expectTypeOf<Tags["cesium-map"]>().toHaveProperty("key");
    expectTypeOf<Tags["cesium-map"]>().toHaveProperty("style");
    expectTypeOf<Tags["cesium-map"]>().toHaveProperty("children");
    expectTypeOf<Tags["cesium-map"]>().toHaveProperty("onClick");
  });

  it("knows what is ready", () => {
    type Ready<P> = P extends { "oncesium-ready"?: ((event: infer E) => void) | undefined }
      ? E
      : never;
    expectTypeOf<Ready<CesiumElementProps<MapElement>>>().toEqualTypeOf<
      CustomEvent<CesiumWidget>
    >();
    expectTypeOf<Ready<CesiumElementProps<TileLayerElement>>>().toEqualTypeOf<
      CustomEvent<ImageryLayer>
    >();
  });
});
