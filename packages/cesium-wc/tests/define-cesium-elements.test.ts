// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { defineCesiumElements, MapElement, TileLayerElement } from "../src/index.js";

const TAGS = ["cesium-map", "cesium-tile-layer"];

describe("defineCesiumElements", () => {
  it("registers each element under its name, in any registry", () => {
    const define = vi.fn<CustomElementRegistry["define"]>();
    defineCesiumElements({ define, get: () => undefined });
    expect(define.mock.calls).toEqual([
      ["cesium-map", MapElement],
      ["cesium-tile-layer", TileLayerElement],
    ]);
  });

  it("is done by the module for it, and can be done again", async () => {
    expect(TAGS.map((tag) => customElements.get(tag))).toEqual([undefined, undefined]);
    await import("../src/define.js");
    defineCesiumElements();
    expect(TAGS.map((tag) => customElements.get(tag))).toEqual([MapElement, TileLayerElement]);
  });
});
