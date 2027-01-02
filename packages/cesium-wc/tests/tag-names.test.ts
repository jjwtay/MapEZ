/// <reference types="vite/client" />
import type { CesiumWidget } from "cesium";
import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";
import type {
  ArcGISFeatureLayerElement,
  CesiumElementTagNameMap,
  LayerFeature,
  LayerHitEvent,
  MapElement,
  TileLayerElement,
  WMSTileLayerElement,
} from "../src/index.js";
import type { WMTSTileLayerElement } from "../src/wmts.js";

const modules: Readonly<Record<string, string>> = import.meta.glob("../src/define{,-wmts}.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

const made = () => document.createElement("cesium-map");
const found = () => document.querySelector("cesium-tile-layer");
const listen = (map: HTMLElementTagNameMap["cesium-map"], layer: WMSTileLayerElement) => {
  map.addEventListener("cesium-ready", ({ detail }) => {
    expectTypeOf(detail).toEqualTypeOf<CesiumWidget>();
  });
  layer.addEventListener("click", (event) => {
    expectTypeOf(event).toEqualTypeOf<LayerHitEvent<readonly LayerFeature[]>>();
  });
};

describe("the tag names", () => {
  it("give the classes of the elements", () => {
    expectTypeOf(made).returns.toEqualTypeOf<MapElement>();
    expectTypeOf(found).returns.toEqualTypeOf<TileLayerElement | null>();
    expectTypeOf<HTMLElementTagNameMap>().toExtend<CesiumElementTagNameMap>();
    expectTypeOf<HTMLElementTagNameMap["cesium-tile-layer"]>().toEqualTypeOf<TileLayerElement>();
    expectTypeOf<
      HTMLElementTagNameMap["cesium-arcgis-feature-layer"]
    >().toEqualTypeOf<ArcGISFeatureLayerElement>();
  });

  it("have that of WMTS only on its own, as it is registered", () => {
    expectTypeOf<
      HTMLElementTagNameMap["cesium-wmts-tile-layer"]
    >().toEqualTypeOf<WMTSTileLayerElement>();
    expectTypeOf<CesiumElementTagNameMap>().not.toHaveProperty("cesium-wmts-tile-layer");
  });

  it("give the events their types", () => {
    expectTypeOf(listen).returns.toBeVoid();
  });

  // TypeScript leaves out imports that only run something, and with them the tag names.
  it.each([
    ["define", "./define-cesium-elements.js"],
    ["define-wmts", "./elements/wmts-tile-layer-element.js"],
  ])("are in the types of an app that only imports %s", (name, from) => {
    const { outputText } = ts.transpileDeclaration(modules[`../src/${name}.ts`] ?? "", {});
    expect(outputText).toContain(`from "${from}";`);
  });
});
