// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  ArcGISFeatureLayerElement,
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  defineCesiumElements,
  MapElement,
  TileLayerElement,
  WMSTileLayerElement,
} from "../src/index.js";

const TAGS = [
  "cesium-arcgis-feature-layer",
  "cesium-arcgis-image-layer",
  "cesium-arcgis-map-layer",
  "cesium-map",
  "cesium-tile-layer",
  "cesium-wms-tile-layer",
];
const CLASSES = [
  ArcGISFeatureLayerElement,
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  MapElement,
  TileLayerElement,
  WMSTileLayerElement,
];

describe("defineCesiumElements", () => {
  it("registers each element under its name, in any registry", () => {
    const define = vi.fn<CustomElementRegistry["define"]>();
    defineCesiumElements({ define, get: () => undefined });
    expect(define.mock.calls).toEqual(TAGS.map((tag, index) => [tag, CLASSES[index]]));
  });

  it("is done by the module for it, and can be done again", async () => {
    expect(TAGS.map((tag) => customElements.get(tag))).toEqual(TAGS.map(() => undefined));
    await import("../src/define.js");
    defineCesiumElements();
    expect(TAGS.map((tag) => customElements.get(tag))).toEqual(CLASSES);
  });
});
