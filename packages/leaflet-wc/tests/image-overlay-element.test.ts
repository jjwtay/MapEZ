// @vitest-environment jsdom
import { ImageOverlay, type SVGOverlay, type VideoOverlay } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { ImageOverlayElement, LayerElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const setup = (attributes: string) => {
  const { root, map } = inPane(`<leaflet-image-overlay ${attributes}></leaflet-image-overlay>`);
  return { map, element: query(root, "leaflet-image-overlay", ImageOverlayElement) };
};

describe("ImageOverlayElement", () => {
  it("is registered as <leaflet-image-overlay> and extends LayerElement", () => {
    expect(ImageOverlayElement.elementName).toBe("leaflet-image-overlay");
    expect(customElements.get("leaflet-image-overlay")).toBe(ImageOverlayElement);
    expect(document.createElement("leaflet-image-overlay")).toBeInstanceOf(LayerElement);
    expectTypeOf<ImageOverlayElement["leaflet"]>().toEqualTypeOf<
      ImageOverlay | VideoOverlay | SVGOverlay | undefined
    >();
  });

  it("adds an ImageOverlay with the url, bounds and options", () => {
    const { map, element } = setup(
      `url="https://img.example/a.png" bounds="[[0, 0], [10, 20]]" opacity="0.5" alt="A map"
       interactive z-index="2" decoding="async" leaflet-class-name="photo" error-overlay-url="https://img.example/x.png"`,
    );
    const layer = leafletOf(element);

    expect(layer).toBeInstanceOf(ImageOverlay);
    expect(map.leaflet?.hasLayer(layer)).toBe(true);
    expect(layer.getBounds().getNorthEast()).toMatchObject({ lat: 10, lng: 20 });
    expect(layer.options).toMatchObject({
      opacity: 0.5,
      alt: "A map",
      interactive: true,
      zIndex: 2,
      decoding: "async",
      className: "photo",
      errorOverlayUrl: "https://img.example/x.png",
      pane: "p",
    });
  });

  it("needs both a url and bounds", () => {
    const { element } = setup(`url="https://img.example/a.png"`);
    expect(element.leaflet).toBeUndefined();

    element.bounds = [
      [0, 0],
      [1, 1],
    ];
    expect(element.leaflet).toBeInstanceOf(ImageOverlay);
  });

  it("updates url, bounds, opacity and z-index in place", () => {
    const { element } = setup(`url="https://img.example/a.png" bounds="0, 0, 1, 1"`);
    const layer = leafletOf(element);
    const setUrl = vi.spyOn(layer, "setUrl");
    const setOpacity = vi.spyOn(layer, "setOpacity");
    const setZIndex = vi.spyOn(layer, "setZIndex");

    element.setAttribute("url", "https://img.example/b.png");
    element.setAttribute("bounds", "0, 0, 5, 5");
    element.opacity = 0.3;
    element.zIndex = 9;

    expect(element.leaflet).toBe(layer);
    expect(setUrl).toHaveBeenCalledWith("https://img.example/b.png");
    expect(layer.getBounds().getNorthEast()).toMatchObject({ lat: 5, lng: 5 });
    expect(setOpacity).toHaveBeenCalledWith(0.3);
    expect(setZIndex).toHaveBeenCalledWith(9);
  });

  it("replaces the overlay for other options", async () => {
    const { element } = setup(`url="https://img.example/a.png" bounds="0, 0, 1, 1"`);
    const before = element.leaflet;

    element.setAttribute("alt", "Changed");
    await settle();

    expect(element.leaflet).not.toBe(before);
    expect(element.leaflet?.options.alt).toBe("Changed");
  });
});
