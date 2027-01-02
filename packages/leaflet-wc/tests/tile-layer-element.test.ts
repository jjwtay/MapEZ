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

/** The Leaflet layers that are on a map. */
const layersOn = (map: MapElement) => {
  const layers: unknown[] = [];
  map.leaflet?.eachLayer((layer) => layers.push(layer));
  return layers;
};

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

  describe("url-values", () => {
    const KEYED = "https://tiles.example/{style}/{z}/{x}/{y}.png?key={apikey}";
    const at = Object.assign(new Point(1, 2), { z: 3 });
    const addressOf = ({ leaflet }: TileLayerElement) => leaflet?.getTileUrl(at);

    it("gives the values for placeholders of your own in the url", () => {
      const { element } = setup(
        `<leaflet-tile-layer url="${KEYED}" url-values='{"apikey": "a-1", "style": 7}'></leaflet-tile-layer>`,
      );

      expect(element.urlValues).toEqual({ apikey: "a-1", style: 7 });
      expect(addressOf(element)).toBe("https://tiles.example/7/3/1/2.png?key=a-1");
      expectTypeOf(element.urlValues).toEqualTypeOf<
        Readonly<Record<string, string | number | boolean | undefined>> | undefined
      >();
    });

    it("finds a placeholder with spaces, and one that is there twice", () => {
      const { element } = setup(
        `<leaflet-tile-layer url="https://{ my-host }.example/{my-host}/{z}" url-values='{"my-host": "a"}'></leaflet-tile-layer>`,
      );

      expect(addressOf(element)).toBe("https://a.example/a/3");
    });

    it("takes values that are empty, 0 or false", () => {
      const { element } = setup(
        `<leaflet-tile-layer url="https://tiles.example/{a}/{b}/{c}/{z}" url-values='{"a": "", "b": 0, "c": false}'></leaflet-tile-layer>`,
      );

      expect(addressOf(element)).toBe("https://tiles.example//0/false/3");
    });

    it("needs no values for what Leaflet fills in for each tile", () => {
      const { element } = setup(
        `<leaflet-tile-layer url="https://{s}.example/{z}/{x}/{y}/{-y}{r}"></leaflet-tile-layer>`,
      );

      expect(addressOf(element)).toBe("https://a.example/3/1/2/5");
    });

    it("does not take them for options of Leaflet", () => {
      const { element } = setup(
        `<leaflet-tile-layer url="https://tiles.example/{opacity}/{z}/{x}/{y}{r}" url-values='{"opacity": 0.1, "r": "@3x"}'></leaflet-tile-layer>`,
      );

      expect(element.leaflet?.options.opacity).toBe(1);
      expect(addressOf(element)).toBe("https://tiles.example/0.1/3/1/2@3x");
    });

    it("still takes the options of the layer for placeholders", () => {
      const { element } = setup(
        `<leaflet-tile-layer url="https://tiles.example/{tileSize}/{z}/{x}/{y}" tile-size="512"></leaflet-tile-layer>`,
      );

      expect(addressOf(element)).toBe("https://tiles.example/512/3/1/2");
    });

    it("updates the layer in place", async () => {
      const { element } = setup(
        `<leaflet-tile-layer url="${KEYED}" url-values='{"apikey": "a", "style": "light"}'></leaflet-tile-layer>`,
      );
      const layer = element.leaflet;

      element.urlValues = { apikey: "a", style: "dark" };
      expect(addressOf(element)).toBe("https://tiles.example/dark/3/1/2.png?key=a");
      element.url = "https://other.example/{style}/{z}";
      expect(addressOf(element)).toBe("https://other.example/dark/3");
      element.url = TILES;
      element.removeAttribute("url-values");
      element.urlValues = undefined;
      await settle();

      expect(addressOf(element)).toBe("https://tiles.example/3/1/2.png");
      expect(element.leaflet).toBe(layer);
    });

    it("does not ask for the tiles again when the values are the same", () => {
      const { element } = setup(
        `<leaflet-tile-layer url="${KEYED}" url-values='{"apikey": "a", "style": "light"}'></leaflet-tile-layer>`,
      );
      if (!element.leaflet) throw new Error("no layer");
      const redraw = vi.spyOn(element.leaflet, "redraw");

      element.urlValues = { apikey: "a", style: "light" };
      expect(redraw).not.toHaveBeenCalled();
      element.urlValues = { apikey: "b", style: "light" };
      expect(redraw).toHaveBeenCalledOnce();
    });

    it("adds no layer until each placeholder has a value", () => {
      const { map, element } = setup(`<leaflet-tile-layer url="${KEYED}"></leaflet-tile-layer>`);

      expect(element.leaflet).toBeUndefined();
      element.urlValues = { style: "light" };
      expect(element.leaflet).toBeUndefined();
      element.urlValues = { style: "light", apikey: undefined };
      expect(element.leaflet).toBeUndefined();
      expect(layersOn(map)).toEqual([]);

      element.urlValues = { style: "light", apikey: "a" };
      expect(addressOf(element)).toBe("https://tiles.example/light/3/1/2.png?key=a");
      expect(layersOn(map)).toEqual([element.leaflet]);
    });

    it("says once which value is missing, unless it is undefined on purpose", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { element } = setup(`<leaflet-tile-layer url="${KEYED}"></leaflet-tile-layer>`);
      element.opacity = 0.5;
      element.attribution = "© Tiles";
      await settle();
      expect(warn.mock.calls).toEqual([["<leaflet-tile-layer>: no value for {style} in url"]]);

      warn.mockClear();
      element.urlValues = { style: "light" };
      await settle();
      expect(warn.mock.calls).toEqual([["<leaflet-tile-layer>: no value for {apikey} in url"]]);

      warn.mockClear();
      element.urlValues = { style: undefined };
      await settle();
      element.urlValues = { style: "light", apikey: undefined };
      await settle();
      element.urlValues = { style: "light", apikey: "a" };
      await settle();
      expect(element.leaflet).toBeInstanceOf(TileLayer);
      expect(warn).not.toHaveBeenCalled();

      element.urlValues = { style: "light" };
      await settle();
      expect(warn).toHaveBeenCalledOnce();
    });

    it("removes the layer when a value is gone", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const { map, element } = setup(
        `<leaflet-tile-layer url="${KEYED}" url-values='{"apikey": "a", "style": "light"}'></leaflet-tile-layer>`,
      );

      element.removeAttribute("url-values");
      await settle();

      expect(element.leaflet).toBeUndefined();
      expect(layersOn(map)).toEqual([]);
    });

    it.each(["url first", "values first"])(
      "takes a new url and its values one after the other, %s",
      async (order) => {
        const { map, element } = setup(
          `<leaflet-tile-layer url="https://old.example/{old}/{z}" url-values='{"old": 1}'></leaflet-tile-layer>`,
        );
        const asked = vi.spyOn(TileLayer.prototype, "redraw");
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const ready = vi.fn<(event: Event) => void>();
        element.addEventListener("leaflet-ready", ready);
        const url = "https://new.example/{fresh}/{z}";
        const urlValues = { fresh: 2 };

        Object.assign(element, order === "url first" ? { url, urlValues } : { urlValues, url });
        await settle();

        expect(addressOf(element)).toBe("https://new.example/2/3");
        expect(layersOn(map)).toEqual([element.leaflet]);
        expect(ready).toHaveBeenCalledOnce();
        // Else the tiles would be asked for twice, since the layer is a new one.
        expect(asked.mock.contexts.filter((layer) => layer !== element.leaflet)).toEqual([]);

        expect(warn).not.toHaveBeenCalled();

        const layer = element.leaflet;
        element.urlValues = { fresh: 3 };
        expect(addressOf(element)).toBe("https://new.example/3/3");
        expect(element.leaflet).toBe(layer);
      },
    );

    it("ignores what is no JSON object", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { element } = setup(
        `<leaflet-tile-layer url="${TILES}" url-values="a"></leaflet-tile-layer>`,
      );

      expect(element.urlValues).toBeUndefined();
      expect(element.leaflet).toBeInstanceOf(TileLayer);
      expect(warn).toHaveBeenCalledOnce();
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
