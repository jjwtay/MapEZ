// @vitest-environment jsdom
import { CircleMarker, type Circle } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { CircleMarkerElement, PathElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const setup = (attributes: string) =>
  query(
    inPane(`<leaflet-circle-marker ${attributes}></leaflet-circle-marker>`).root,
    "leaflet-circle-marker",
    CircleMarkerElement,
  );

describe("CircleMarkerElement", () => {
  it("is registered as <leaflet-circle-marker> and extends PathElement", () => {
    expect(CircleMarkerElement.elementName).toBe("leaflet-circle-marker");
    expect(customElements.get("leaflet-circle-marker")).toBe(CircleMarkerElement);
    expect(document.createElement("leaflet-circle-marker")).toBeInstanceOf(PathElement);
    expectTypeOf<CircleMarkerElement["leaflet"]>().toEqualTypeOf<
      CircleMarker | Circle | undefined
    >();
  });

  it("adds a CircleMarker at its latlng with a pixel radius", () => {
    const layer = leafletOf(setup(`latlng="5, 6" radius="12" color="orange"`));

    expect(layer).toBeInstanceOf(CircleMarker);
    expect(layer.getLatLng()).toMatchObject({ lat: 5, lng: 6 });
    expect(layer.getRadius()).toBe(12);
    expect(layer.options.color).toBe("orange");
  });

  it("needs a latlng", () => {
    expect(setup(`radius="5"`).leaflet).toBeUndefined();
  });

  it("updates position, radius and style in place", () => {
    const element = setup(`latlng="0, 0"`);
    const layer = leafletOf(element);

    element.setAttribute("latlng", "1, 2");
    element.radius = 20;
    element.fillOpacity = 0.9;

    expect(element.leaflet).toBe(layer);
    expect(layer.getLatLng()).toMatchObject({ lat: 1, lng: 2 });
    expect(layer.getRadius()).toBe(20);
    expect(layer.options.fillOpacity).toBe(0.9);
  });

  it("replaces the layer for options outside the style", async () => {
    const element = setup(`latlng="0, 0"`);
    const before = element.leaflet;

    element.setAttribute("interactive", "false");
    await settle();

    expect(element.leaflet).not.toBe(before);
    expect(element.leaflet?.options.interactive).toBe(false);
  });
});
