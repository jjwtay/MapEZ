// @vitest-environment jsdom
import { Polygon, type Rectangle } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { PolygonElement, PolylineElement } from "../src/index.js";
import { inPane, leafletOf, query } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("PolygonElement", () => {
  it("is registered as <leaflet-polygon> and extends PolylineElement", () => {
    expect(PolygonElement.elementName).toBe("leaflet-polygon");
    expect(customElements.get("leaflet-polygon")).toBe(PolygonElement);
    expect(document.createElement("leaflet-polygon")).toBeInstanceOf(PolylineElement);
    expectTypeOf<PolygonElement["leaflet"]>().toEqualTypeOf<Polygon | Rectangle | undefined>();
  });

  it("adds a Polygon, including one with holes", () => {
    const { root } = inPane(
      `<leaflet-polygon fill-color="#f00" latlngs="[[[0, 0], [10, 0], [10, 10]], [[2, 2], [3, 2], [3, 3]]]"></leaflet-polygon>`,
    );
    const layer = leafletOf(query(root, "leaflet-polygon", PolygonElement));

    expect(layer).toBeInstanceOf(Polygon);
    expect(layer.getLatLngs()).toHaveLength(2);
    expect(layer.options.fillColor).toBe("#f00");
  });
});
