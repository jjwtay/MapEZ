// @vitest-environment jsdom
import { Circle } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { CircleElement, CircleMarkerElement } from "../src/index.js";
import { inPane, leafletOf, query } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("CircleElement", () => {
  it("is registered as <leaflet-circle> and extends CircleMarkerElement", () => {
    expect(CircleElement.elementName).toBe("leaflet-circle");
    expect(customElements.get("leaflet-circle")).toBe(CircleElement);
    expect(document.createElement("leaflet-circle")).toBeInstanceOf(CircleMarkerElement);
    expectTypeOf<CircleElement["leaflet"]>().toEqualTypeOf<Circle | undefined>();
  });

  it("adds a Circle with a radius in metres, updated in place", () => {
    const element = query(
      inPane(`<leaflet-circle latlng="51.5, -0.12" radius="500"></leaflet-circle>`).root,
      "leaflet-circle",
      CircleElement,
    );
    const layer = leafletOf(element);

    expect(layer).toBeInstanceOf(Circle);
    expect(layer.getRadius()).toBe(500);

    element.radius = 1000;
    expect(element.leaflet).toBe(layer);
    expect(layer.getRadius()).toBe(1000);
  });
});
