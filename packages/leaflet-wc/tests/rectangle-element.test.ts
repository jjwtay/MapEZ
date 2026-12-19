// @vitest-environment jsdom
import { Rectangle } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { PolygonElement, RectangleElement } from "../src/index.js";
import { inPane, leafletOf, query } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

const setup = (attributes: string) =>
  query(
    inPane(`<leaflet-rectangle ${attributes}></leaflet-rectangle>`).root,
    "leaflet-rectangle",
    RectangleElement,
  );

describe("RectangleElement", () => {
  it("is registered as <leaflet-rectangle> and extends PolygonElement", () => {
    expect(RectangleElement.elementName).toBe("leaflet-rectangle");
    expect(customElements.get("leaflet-rectangle")).toBe(RectangleElement);
    expect(document.createElement("leaflet-rectangle")).toBeInstanceOf(PolygonElement);
    expectTypeOf<RectangleElement["leaflet"]>().toEqualTypeOf<Rectangle | undefined>();
  });

  it("adds a Rectangle covering its bounds", () => {
    const layer = leafletOf(setup(`bounds="0, 0, 10, 20" color="purple"`));

    expect(layer).toBeInstanceOf(Rectangle);
    expect(layer.getBounds().getNorthEast()).toMatchObject({ lat: 10, lng: 20 });
    expect(layer.options.color).toBe("purple");
  });

  it("needs bounds", () => {
    expect(setup("").leaflet).toBeUndefined();
  });

  it("updates its bounds in place", () => {
    const element = setup(`bounds="0, 0, 1, 1"`);
    const layer = leafletOf(element);

    element.bounds = [
      [0, 0],
      [5, 6],
    ];

    expect(element.leaflet).toBe(layer);
    expect(layer.getBounds().getNorthEast()).toMatchObject({ lat: 5, lng: 6 });
  });
});
