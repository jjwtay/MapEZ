// @vitest-environment jsdom
import { Point, TileLayer } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  GridLayerElement,
  LayerElement,
  LeafletElement,
  MapElement,
  PaneElement,
  TileLayerElement,
} from "../src/index.js";
import { mount, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const TILES = "https://tiles.example/{z}/{x}/{y}.png";

/** Mounts a map with one pane holding the given tile layer markup. */
function setup(layerHtml: string) {
  const root = mount(`
    <leaflet-map center="0, 0" zoom="2">
      <leaflet-pane name="base">${layerHtml}</leaflet-pane>
      <leaflet-pane name="other"></leaflet-pane>
    </leaflet-map>`);
  return {
    root,
    map: query(root, "leaflet-map", MapElement),
    element: query(root, "leaflet-tile-layer", TileLayerElement),
  };
}

describe("TileLayerElement", () => {
  it("is registered as <leaflet-tile-layer> and follows Leaflet's inheritance", () => {
    expect(TileLayerElement.elementName).toBe("leaflet-tile-layer");
    expect(customElements.get("leaflet-tile-layer")).toBe(TileLayerElement);
    const element = document.createElement("leaflet-tile-layer");
    expect(element).toBeInstanceOf(GridLayerElement);
    expect(element).toBeInstanceOf(LayerElement);
    expect(element).toBeInstanceOf(LeafletElement);
    expectTypeOf<TileLayerElement["leaflet"]>().toEqualTypeOf<TileLayer | undefined>();
  });

  it("adds a TileLayer with the element's options to the map", () => {
    const { map, element } = setup(
      `<leaflet-tile-layer url="${TILES}" opacity="0.5" subdomains="abc" max-zoom="18"
         attribution="© Tiles" z-index="3" tile-size="512" no-wrap leaflet-class-name="tiles"></leaflet-tile-layer>`,
    );
    const layer = element.leaflet;

    expect(layer).toBeInstanceOf(TileLayer);
    expect(layer && map.leaflet?.hasLayer(layer)).toBe(true);
    expect(layer?.options).toMatchObject({
      opacity: 0.5,
      subdomains: ["a", "b", "c"],
      maxZoom: 18,
      attribution: "© Tiles",
      zIndex: 3,
      tileSize: 512,
      noWrap: true,
      className: "tiles",
      pane: "base",
    });
    expect(layer?.getTileUrl(Object.assign(new Point(1, 2), { z: 3 }))).toBe(
      "https://tiles.example/3/1/2.png",
    );
  });

  it("exposes options as typed properties", () => {
    const { element } = setup(
      `<leaflet-tile-layer url="${TILES}" opacity="0.5"></leaflet-tile-layer>`,
    );

    expect(element.url).toBe(TILES);
    expect(element.opacity).toBe(0.5);
    expectTypeOf(element.url).toEqualTypeOf<string | undefined>();
    expectTypeOf(element.opacity).toEqualTypeOf<number | undefined>();
  });

  it("can be a direct child of the map, using its pane option", () => {
    const root = mount(`
      <leaflet-map center="0, 0" zoom="2">
        <leaflet-tile-layer url="${TILES}" pane="overlayPane"></leaflet-tile-layer>
      </leaflet-map>`);
    const map = query(root, "leaflet-map", MapElement).leaflet;
    const layer = query(root, "leaflet-tile-layer", TileLayerElement).leaflet;

    expect(layer?.getContainer()?.parentElement).toBe(map?.getPane("overlayPane"));
  });

  describe("reactive updates", () => {
    it("calls setUrl, setOpacity and setZIndex on the existing layer", () => {
      const { element } = setup(`<leaflet-tile-layer url="${TILES}"></leaflet-tile-layer>`);
      const layer = element.leaflet;
      if (!layer) throw new Error("no layer");
      const setUrl = vi.spyOn(layer, "setUrl");
      const setOpacity = vi.spyOn(layer, "setOpacity");
      const setZIndex = vi.spyOn(layer, "setZIndex");

      element.setAttribute("url", "https://other.example/{z}/{x}/{y}.png");
      element.opacity = 0.25;
      element.setAttribute("z-index", "7");

      expect(element.leaflet).toBe(layer);
      expect(setUrl).toHaveBeenCalledWith("https://other.example/{z}/{x}/{y}.png");
      expect(setOpacity).toHaveBeenCalledWith(0.25);
      expect(setZIndex).toHaveBeenCalledWith(7);
    });

    it("replaces the layer once for options Leaflet only reads at creation", async () => {
      const { map, element } = setup(`<leaflet-tile-layer url="${TILES}"></leaflet-tile-layer>`);
      const before = element.leaflet;
      const ready = vi.fn<(event: Event) => void>();
      element.addEventListener("leaflet-ready", ready);

      element.setAttribute("subdomains", "xyz");
      element.tms = true;
      await settle();

      const after = element.leaflet;
      expect(after).not.toBe(before);
      expect(after?.options).toMatchObject({ subdomains: ["x", "y", "z"], tms: true });
      expect(before && map.leaflet?.hasLayer(before)).toBe(false);
      expect(after && map.leaflet?.hasLayer(after)).toBe(true);
      expect(ready).toHaveBeenCalledOnce();
    });
  });

  it("adds no layer until it has a url", () => {
    const { element } = setup(`<leaflet-tile-layer></leaflet-tile-layer>`);

    expect(element.leaflet).toBeUndefined();

    element.url = TILES;
    expect(element.leaflet).toBeInstanceOf(TileLayer);
  });

  it("removes its layer when removed from the document", () => {
    const { map, element } = setup(`<leaflet-tile-layer url="${TILES}"></leaflet-tile-layer>`);
    const layer = element.leaflet;

    element.remove();

    expect(element.leaflet).toBeUndefined();
    expect(layer && map.leaflet?.hasLayer(layer)).toBe(false);
  });

  it("moves to another pane when moved to another pane element", () => {
    const { root, map, element } = setup(
      `<leaflet-tile-layer url="${TILES}"></leaflet-tile-layer>`,
    );
    const other = query(root, '[name="other"]', PaneElement);

    other.append(element);

    expect(element.leaflet?.options.pane).toBe("other");
    expect(element.leaflet?.getContainer()?.parentElement).toBe(map.leaflet?.getPane("other"));
  });

  it("joins the map when its pane and map are assembled later", () => {
    const map = document.createElement("leaflet-map");
    map.setAttribute("center", "0, 0");
    map.setAttribute("zoom", "2");
    const pane = document.createElement("leaflet-pane");
    const layer = document.createElement("leaflet-tile-layer");
    layer.setAttribute("url", TILES);
    pane.append(layer);
    map.append(pane);

    document.body.append(map);

    expect(layer instanceof TileLayerElement && layer.leaflet).toBeInstanceOf(TileLayer);
  });
});
