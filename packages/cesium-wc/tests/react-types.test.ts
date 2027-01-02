import type { Billboard, CesiumWidget, ImageryLayer, Viewer } from "cesium";
import type { JSX, Ref } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type {
  LayerHitEvent,
  LoginNeeded,
  MapElement,
  MapPointerEvent,
  TileLayerElement,
} from "../src/index.js";
import type { CesiumElementProps, CesiumElements } from "../src/react.js";

type Tags = JSX.IntrinsicElements;

/** What a handler in the props gets. */
type Of<P, K extends string> = P extends { [Key in K]?: infer H }
  ? NonNullable<H> extends (event: infer E) => void
    ? E
    : never
  : never;

describe("the types of the tags in React", () => {
  it("has every element", () => {
    expectTypeOf<Extract<keyof Tags, `cesium-${string}`>>().toEqualTypeOf<
      | "cesium-arcgis-feature-layer"
      | "cesium-arcgis-image-layer"
      | "cesium-arcgis-map-layer"
      | "cesium-map"
      | "cesium-marker"
      | "cesium-popup"
      | "cesium-tile-layer"
      | "cesium-wms-tile-layer"
      | "cesium-wmts-tile-layer"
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

  it("takes a function for the hits of a certain layer as the content of a popup", () => {
    expectTypeOf<{
      contentOf: (hit: readonly { readonly id: string }[]) => string | undefined;
      open: boolean;
    }>().toExtend<Tags["cesium-popup"]>();
    expectTypeOf<{ contentOf: () => number }>().not.toExtend<Tags["cesium-popup"]>();
    expectTypeOf<{ latLng: [number, number]; imageSize: [number, number] }>().toExtend<
      Tags["cesium-marker"]
    >();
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

  it("knows the events of the map and of its layers", () => {
    expectTypeOf<Of<Tags["cesium-map"], "onclick">>().toEqualTypeOf<MapPointerEvent>();
    expectTypeOf<Of<Tags["cesium-tile-layer"], "onclick">>().toEqualTypeOf<LayerHitEvent>();
    expectTypeOf<Of<Tags["cesium-tile-layer"], "onpointerout">>().toEqualTypeOf<LayerHitEvent>();
    expectTypeOf<Of<CesiumElementProps<TileLayerElement<"town">>, "onclick">>().toEqualTypeOf<
      LayerHitEvent<"town">
    >();
    // A handler can say what the hit is.
    expectTypeOf<{ onclick: (event: LayerHitEvent<"town">) => void }>().toExtend<
      Tags["cesium-tile-layer"]
    >();
    expectTypeOf<{ hitTest: () => number; yieldAfter: number; giveUpAfter: number }>().toExtend<
      Tags["cesium-tile-layer"]
    >();
    expectTypeOf<Tags["cesium-tile-layer"]>().not.toHaveProperty("onClick");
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

  it("knows where the event for a login can come from", () => {
    type Handler = ((event: CustomEvent<LoginNeeded>) => void) | undefined;
    expectTypeOf<Tags["cesium-map"]>()
      .toHaveProperty("oncesium-login-needed")
      .toEqualTypeOf<Handler>();
    expectTypeOf<Tags["cesium-arcgis-image-layer"]>()
      .toHaveProperty("oncesium-login-needed")
      .toEqualTypeOf<Handler>();
    expectTypeOf<Tags["cesium-tile-layer"]>().not.toHaveProperty("oncesium-login-needed");
    expectTypeOf<Of<Tags["cesium-map"], "onpopupopen">>().toEqualTypeOf<Event>();
    expectTypeOf<Of<Tags["cesium-popup"], "onpopupclose">>().toEqualTypeOf<Event>();
    expectTypeOf<Of<Tags["cesium-marker"], "onclick">>().toEqualTypeOf<LayerHitEvent<Billboard>>();
  });

  it("leaves out what is no option", () => {
    expectTypeOf<Tags["cesium-wms-tile-layer"]>().not.toHaveProperty("featuresAt");
    expectTypeOf<Tags["cesium-wmts-tile-layer"]>().not.toHaveProperty("featuresAt");
    expectTypeOf<Tags["cesium-arcgis-map-layer"]>().not.toHaveProperty("featuresAt");
    expectTypeOf<Tags["cesium-arcgis-map-layer"]>().not.toHaveProperty("loginNeeded");
    expectTypeOf<Tags["cesium-arcgis-image-layer"]>().not.toHaveProperty("valueAt");
  });
});
