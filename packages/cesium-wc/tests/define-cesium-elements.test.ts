// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  ArcGISFeatureLayerElement,
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  type CesiumElementTagNameMap,
  defineCesiumElements,
  MapElement,
  MarkerElement,
  PopupElement,
  TileLayerElement,
  WMSTileLayerElement,
} from "../src/index.js";

const ELEMENTS = {
  "cesium-arcgis-feature-layer": ArcGISFeatureLayerElement,
  "cesium-arcgis-image-layer": ArcGISImageLayerElement,
  "cesium-arcgis-map-layer": ArcGISMapLayerElement,
  "cesium-map": MapElement,
  "cesium-marker": MarkerElement,
  "cesium-popup": PopupElement,
  "cesium-tile-layer": TileLayerElement,
  "cesium-wms-tile-layer": WMSTileLayerElement,
} satisfies {
  readonly [K in keyof CesiumElementTagNameMap]: new () => CesiumElementTagNameMap[K];
};
const TAGS = Object.keys(ELEMENTS);
const CLASSES = Object.values(ELEMENTS);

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
