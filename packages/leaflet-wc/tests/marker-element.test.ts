// @vitest-environment jsdom
import { DivIcon, Marker } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { LayerElement, MarkerElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const setup = (attributes: string) => {
  const { root, map } = inPane(`<leaflet-marker ${attributes}></leaflet-marker>`);
  return { map, element: query(root, "leaflet-marker", MarkerElement) };
};

describe("MarkerElement", () => {
  it("is registered as <leaflet-marker> and extends LayerElement", () => {
    expect(MarkerElement.elementName).toBe("leaflet-marker");
    expect(customElements.get("leaflet-marker")).toBe(MarkerElement);
    expect(document.createElement("leaflet-marker")).toBeInstanceOf(LayerElement);
    expectTypeOf<MarkerElement["leaflet"]>().toEqualTypeOf<Marker | undefined>();
  });

  it("adds a Marker at its latlng with the options", () => {
    const { map, element } = setup(
      `latlng="51.5, -0.12" leaflet-title="London" alt="Pin" opacity="0.7" z-index-offset="100"
       rise-on-hover rise-offset="300" keyboard="false" leaflet-draggable auto-pan-padding="20, 30"`,
    );
    const marker = leafletOf(element);

    expect(marker).toBeInstanceOf(Marker);
    expect(map.leaflet?.hasLayer(marker)).toBe(true);
    expect(marker.getLatLng()).toMatchObject({ lat: 51.5, lng: -0.12 });
    expect(marker.options).toMatchObject({
      title: "London",
      alt: "Pin",
      opacity: 0.7,
      zIndexOffset: 100,
      riseOnHover: true,
      riseOffset: 300,
      keyboard: false,
      pane: "p",
    });
    expect(marker.options.autoPanPadding).toMatchObject({ x: 20, y: 30 });
    expect(marker.dragging?.enabled()).toBe(true);
  });

  it("needs a latlng", () => {
    const { element } = setup("");
    expect(element.leaflet).toBeUndefined();

    element.latLng = [1, 2];
    expect(element.leaflet).toBeInstanceOf(Marker);
  });

  it("updates position, opacity, z-index offset, rotation, icon and dragging in place", () => {
    const { element } = setup(`latlng="0, 0"`);
    const marker = leafletOf(element);
    const icon = new DivIcon({ html: "★" });

    element.setAttribute("latlng", "10, 20");
    element.opacity = 0.4;
    element.setAttribute("z-index-offset", "50");
    element.rotation = 45;
    element.icon = icon;
    element.leafletDraggable = true;

    expect(element.leaflet).toBe(marker);
    expect(marker.getLatLng()).toMatchObject({ lat: 10, lng: 20 });
    expect(marker.options).toMatchObject({ opacity: 0.4, zIndexOffset: 50 });
    expect(marker.getRotation()).toBe(45);
    expect(marker.getIcon()).toBe(icon);
    expect(marker.dragging?.enabled()).toBe(true);

    element.leafletDraggable = false;
    expect(marker.dragging?.enabled()).toBe(false);
  });

  it("reads its position live, so a dragged marker reports where it is", () => {
    const { element } = setup(`latlng="0, 0"`);

    leafletOf(element).setLatLng([12, 34]);

    expect(element.latLng).toMatchObject({ lat: 12, lng: 34 });
  });

  it("keeps a moved position when replaced or moved to another pane", async () => {
    const { map, element } = setup(`latlng="0, 0"`);
    leafletOf(element).setLatLng([12, 34]);

    element.setAttribute("leaflet-title", "Moved");
    await settle();
    expect(leafletOf(element).getLatLng()).toMatchObject({ lat: 12, lng: 34 });

    leafletOf(element).setLatLng([5, 6]);
    map.append(element);
    expect(leafletOf(element).getLatLng()).toMatchObject({ lat: 5, lng: 6 });
  });

  it("replaces the marker for other options", async () => {
    const { element } = setup(`latlng="0, 0"`);
    const before = element.leaflet;

    element.setAttribute("leaflet-title", "Hello");
    await settle();

    expect(element.leaflet).not.toBe(before);
    expect(element.leaflet?.options.title).toBe("Hello");
  });
});
