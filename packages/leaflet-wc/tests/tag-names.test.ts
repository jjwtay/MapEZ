/// <reference types="vite/client" />
import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";
import type {
  ArcGISFeatureLayerElement,
  LayerFeature,
  LayerHitEvent,
  LeafletElementTagNameMap,
  LoginNeeded,
  MapElement,
  PaneElement,
  TileLayerElement,
  WMSTileLayerElement,
} from "../src/index.js";
import type { WMTSTileLayerElement } from "../src/wmts.js";

const modules: Readonly<Record<string, string>> = import.meta.glob("../src/define{,-wmts}.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

const made = () => document.createElement("leaflet-map");
const found = () => document.querySelector("leaflet-pane");
const listen = (map: HTMLElementTagNameMap["leaflet-map"], layer: WMSTileLayerElement) => {
  map.addEventListener("leaflet-login-needed", ({ detail }) => {
    expectTypeOf(detail).toEqualTypeOf<LoginNeeded>();
  });
  layer.addEventListener("click", (event) => {
    expectTypeOf(event).toEqualTypeOf<LayerHitEvent<readonly LayerFeature[]>>();
  });
};

describe("the tag names", () => {
  it("give the classes of the elements", () => {
    expectTypeOf(made).returns.toEqualTypeOf<MapElement>();
    expectTypeOf(found).returns.toEqualTypeOf<PaneElement | null>();
    expectTypeOf<HTMLElementTagNameMap>().toExtend<LeafletElementTagNameMap>();
    expectTypeOf<HTMLElementTagNameMap["leaflet-tile-layer"]>().toEqualTypeOf<TileLayerElement>();
    expectTypeOf<
      HTMLElementTagNameMap["leaflet-arcgis-feature-layer"]
    >().toEqualTypeOf<ArcGISFeatureLayerElement>();
  });

  it("have that of WMTS only on its own, as it is registered", () => {
    expectTypeOf<
      HTMLElementTagNameMap["leaflet-wmts-tile-layer"]
    >().toEqualTypeOf<WMTSTileLayerElement>();
    expectTypeOf<LeafletElementTagNameMap>().not.toHaveProperty("leaflet-wmts-tile-layer");
  });

  it("give the events their types", () => {
    expectTypeOf(listen).returns.toBeVoid();
  });

  // TypeScript leaves out imports that only run something, and with them the tag names.
  it.each([
    ["define", "./define-leaflet-elements.js"],
    ["define-wmts", "./elements/wmts-tile-layer-element.js"],
  ])("are in the types of an app that only imports %s", (name, from) => {
    const { outputText } = ts.transpileDeclaration(modules[`../src/${name}.ts`] ?? "", {});
    expect(outputText).toContain(`from "${from}";`);
  });
});
