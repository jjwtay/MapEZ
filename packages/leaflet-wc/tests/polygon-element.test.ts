// @vitest-environment jsdom
import { Polygon, type Rectangle } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { PolygonElement, PolylineElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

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

  it("puts leaflet-class-name on the drawn path", async () => {
    const { root } = inPane(
      `<leaflet-polygon leaflet-class-name="area  busy" class="mine" latlngs="[[0, 0], [10, 0], [10, 10]]"></leaflet-polygon>`,
    );
    const element = query(root, "leaflet-polygon", PolygonElement);
    const classes = () => [...(leafletOf(element).getElement()?.classList ?? [])];

    expect(element.leafletClassName).toBe("area  busy");
    expectTypeOf(element.leafletClassName).toEqualTypeOf<string | undefined>();
    expect(classes()).toEqual(expect.arrayContaining(["area", "busy"]));
    expect(classes()).not.toContain("mine");

    element.leafletClassName = "calm";
    await settle();
    expect(classes()).toContain("calm");
    expect(classes()).not.toContain("busy");
    element.removeAttribute("leaflet-class-name");
    element.leafletClassName = undefined;
    await settle();
    expect(classes()).not.toContain("calm");
  });
});
