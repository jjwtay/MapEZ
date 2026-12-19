// @vitest-environment jsdom
import { Polyline, type Polygon, type Rectangle } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { LayerElement, PathElement, PolylineElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const setup = (attributes: string) => {
  const { root, map } = inPane(`<leaflet-polyline ${attributes}></leaflet-polyline>`);
  return { map, element: query(root, "leaflet-polyline", PolylineElement) };
};

describe("PolylineElement", () => {
  it("is registered as <leaflet-polyline> and extends PathElement", () => {
    expect(PolylineElement.elementName).toBe("leaflet-polyline");
    expect(customElements.get("leaflet-polyline")).toBe(PolylineElement);
    const element = document.createElement("leaflet-polyline");
    expect(element).toBeInstanceOf(PathElement);
    expect(element).toBeInstanceOf(LayerElement);
    expectTypeOf<PolylineElement["leaflet"]>().toEqualTypeOf<
      Polyline | Polygon | Rectangle | undefined
    >();
  });

  it("adds a Polyline through its latlngs with path options", () => {
    const { map, element } = setup(
      `latlngs="[[0, 0], [10, 10], [20, 0]]" color="red" weight="5" opacity="0.6" dash-array="4, 8"
       line-cap="square" line-join="bevel" fill fill-color="#00f" fill-opacity="0.1" fill-rule="nonzero"
       stroke smooth-factor="2" no-clip interactive="false"`,
    );
    const layer = leafletOf(element);

    expect(layer).toBeInstanceOf(Polyline);
    expect(map.leaflet?.hasLayer(layer)).toBe(true);
    expect(layer.getLatLngs()).toHaveLength(3);
    expect(layer.options).toMatchObject({
      color: "red",
      weight: 5,
      opacity: 0.6,
      dashArray: "4, 8",
      lineCap: "square",
      lineJoin: "bevel",
      fill: true,
      fillColor: "#00f",
      fillOpacity: 0.1,
      fillRule: "nonzero",
      stroke: true,
      smoothFactor: 2,
      noClip: true,
      interactive: false,
      pane: "p",
    });
  });

  it("needs latlngs", () => {
    const { element } = setup("");
    expect(element.leaflet).toBeUndefined();

    element.latLngs = [
      [0, 0],
      [1, 1],
    ];
    expect(element.leaflet).toBeInstanceOf(Polyline);
  });

  it("updates latlngs and style in place", () => {
    const { element } = setup(`latlngs="[[0, 0], [1, 1]]"`);
    const layer = leafletOf(element);
    const setStyle = vi.spyOn(layer, "setStyle");

    element.setAttribute("latlngs", "[[0, 0], [1, 1], [2, 2]]");
    element.setAttribute("color", "green");
    element.weight = 8;
    element.dashArray = [2, 4];

    expect(element.leaflet).toBe(layer);
    expect(layer.getLatLngs()).toHaveLength(3);
    expect(setStyle).toHaveBeenCalledWith({ color: "green" });
    expect(layer.options).toMatchObject({ color: "green", weight: 8, dashArray: [2, 4] });
  });

  it("replaces the polyline for other options", async () => {
    const { element } = setup(`latlngs="[[0, 0], [1, 1]]"`);
    const before = element.leaflet;

    element.setAttribute("smooth-factor", "3");
    await settle();

    expect(element.leaflet).not.toBe(before);
    expect(element.leaflet?.options.smoothFactor).toBe(3);
  });
});
