// @vitest-environment jsdom
import { SVGOverlay } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { ImageOverlayElement, SVGOverlayElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`;

const setup = (children: string) => {
  const { root, map } = inPane(
    `<leaflet-svg-overlay bounds="0, 0, 1, 1" opacity="0.5">${children}</leaflet-svg-overlay>`,
  );
  return { map, element: query(root, "leaflet-svg-overlay", SVGOverlayElement) };
};

describe("SVGOverlayElement", () => {
  it("is registered as <leaflet-svg-overlay> and extends ImageOverlayElement", () => {
    expect(SVGOverlayElement.elementName).toBe("leaflet-svg-overlay");
    expect(customElements.get("leaflet-svg-overlay")).toBe(SVGOverlayElement);
    expect(document.createElement("leaflet-svg-overlay")).toBeInstanceOf(ImageOverlayElement);
    expectTypeOf<SVGOverlayElement["leaflet"]>().toEqualTypeOf<SVGOverlay | undefined>();
  });

  it("adds an SVGOverlay showing its child <svg>", () => {
    const { map, element } = setup(SVG);
    const svg = element.querySelector("svg");
    const layer = leafletOf(element);

    expect(layer).toBeInstanceOf(SVGOverlay);
    expect(map.leaflet?.hasLayer(layer)).toBe(true);
    expect(layer.getElement().querySelector("rect")).not.toBeNull();
    expect(layer.options.opacity).toBe(0.5);
    expect(svg).toBeNull();
  });

  it("adds nothing without a child <svg>", () => {
    expect(setup("").element.leaflet).toBeUndefined();
  });

  it("shows a child <svg> added later", async () => {
    const { element } = setup("");

    element.innerHTML = SVG;
    await settle();

    expect(element.leaflet).toBeInstanceOf(SVGOverlay);
  });

  it("puts the <svg> back when removed from the map", () => {
    const { element } = setup(SVG);
    const svg = leafletOf(element).getElement();

    element.remove();

    expect(svg.parentElement).toBe(element);
  });
});
