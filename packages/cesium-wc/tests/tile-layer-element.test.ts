// @vitest-environment jsdom
import type * as Cesium from "cesium";
import {
  type ImageryLayer,
  Math as CesiumMath,
  type Rectangle,
  UrlTemplateImageryProvider,
} from "cesium";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImageryLayerElement, TileLayerElement } from "../src/index.js";
import { widgets } from "./fake-widget.js";
import { layerAt, settle, show, urlsOf } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

beforeEach(() => {
  widgets.length = 0;
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const tile = (url: string, more = "") =>
  `<cesium-tile-layer id="${url}" url="${url}" ${more}></cesium-tile-layer>`;

/** A map with one layer, and what CesiumJS has of it. */
function one(attributes: string) {
  const shown = show(
    `<cesium-map><cesium-tile-layer ${attributes}></cesium-tile-layer></cesium-map>`,
  );
  const element = layerAt("cesium-tile-layer");
  const provider = () => {
    const found = element.cesium?.imageryProvider;
    if (!(found instanceof UrlTemplateImageryProvider)) throw new Error("Expected tiles");
    return found;
  };
  return { ...shown, element, provider };
}

const degrees = ({ west, south, east, north }: Rectangle) =>
  [west, south, east, north].map((angle) => Math.round(CesiumMath.toDegrees(angle) * 1e6) / 1e6);

/** Reads what CesiumJS keeps to itself of a layer. */
const levels = (layer: ImageryLayer | undefined) =>
  layer && [Reflect.get(layer, "_minimumTerrainLevel"), Reflect.get(layer, "_maximumTerrainLevel")];

describe("<cesium-tile-layer>", () => {
  it("shows tiles by their address", () => {
    const ready = vi.fn<(event: Event) => void>();
    document.body.addEventListener("cesium-ready", ready, { capture: true });
    const { widget, element, provider } = one(`url="https://a.example/{z}/{x}/{y}.png"`);
    document.body.removeEventListener("cesium-ready", ready, { capture: true });
    expect(widget.scene.imageryLayers.get(0)).toBe(element.cesium);
    expect(provider()).toMatchObject({
      url: "https://a.example/{z}/{x}/{y}.png",
      tileWidth: 256,
      tileHeight: 256,
      minimumLevel: 0,
      maximumLevel: undefined,
    });
    expect(provider().credit).toBeUndefined();
    expect(degrees(provider().rectangle)).toEqual([-180, -85.051129, 180, 85.051129]);
    expect(levels(element.cesium)).toEqual([undefined, undefined]);
    expect(ready.mock.calls.map(([event]) => event.target)).toEqual([
      widget.container.parentElement,
      element,
    ]);
    expect(widget.scene.requestRender).toHaveBeenCalledTimes(1);
    expect(element).toBeInstanceOf(ImageryLayerElement);
  });

  it("needs a url, and a map around it", () => {
    const { widget, element } = one("");
    expect(element.cesium).toBeUndefined();
    element.url = "a";
    expect(urlsOf(widget)).toEqual(["a"]);
    const alone = Object.assign(new TileLayerElement(), { url: "b" });
    document.body.append(alone);
    expect(alone.cesium).toBeUndefined();
  });

  it("takes the addresses of Leaflet too", () => {
    for (const [attributes, url] of [
      [`url="/{z}/{x}/{-y}{r}.png"`, "/{z}/{x}/{reverseY}.png"],
      [`url="/{z}/{x}/{y}.png" tms`, "/{z}/{x}/{reverseY}.png"],
      [`url="/{z}/{x}/{y}.png" tms="false"`, "/{z}/{x}/{y}.png"],
    ] as const) {
      expect(one(attributes).provider().url).toBe(url);
    }
    const { provider, element } = one(`url="//{s}.example/{z}" subdomains="xy"`);
    expect(Reflect.get(provider(), "_subdomains")).toEqual(["x", "y"]);
    expect(element.subdomains).toBe("xy");
    expect(
      Reflect.get(
        one(`url="//{s}.example/{z}" subdomains='["t1", "t2"]'`).provider(),
        "_subdomains",
      ),
    ).toEqual(["t1", "t2"]);
  });

  it("says where the tiles are from, on the map", () => {
    const { provider } = one(`url="a" attribution="&copy; <a href='b'>Tiles</a>"`);
    expect(provider().credit).toMatchObject({
      html: "© <a href='b'>Tiles</a>",
      showOnScreen: true,
    });
  });

  it("asks for no zoom that the server does not have", () => {
    const { provider, element } = one(`url="a" min-zoom="5" max-zoom="12" tile-size="512"`);
    expect(provider()).toMatchObject({
      minimumLevel: 5,
      maximumLevel: 12,
      tileWidth: 512,
      tileHeight: 512,
    });
    // From far away it is not shown, since the globe would need thousands of its tiles.
    expect(levels(element.cesium)).toEqual([4, undefined]);
    expect(levels(one(`url="a" min-zoom="0"`).element.cesium)).toEqual([undefined, undefined]);
  });

  it("covers a part of the globe", () => {
    for (const [bounds, expected] of [
      ["45, 5, 48, 11", [5, 45, 11, 48]],
      ["-20, 185, -10, 190", [-175, -20, -170, -10]],
      ["-20, -180, -10, 180", [-180, -20, 180, -10]],
      ["-20, -200, -10, 200", [-180, -20, 180, -10]],
      ["-20, -190, -10, 170", [-180, -20, 180, -10]],
    ] as const) {
      expect(degrees(one(`url="a" bounds="${bounds}"`).provider().rectangle)).toEqual(expected);
    }
  });

  it("is not stretched over the rest of the globe when it is the lowest layer and has bounds", () => {
    expect(one(`url="a"`).element.cesium?.isBaseLayer()).toBe(true);
    const { widget, element } = one(`url="a" bounds="45, 5, 48, 11"`);
    expect(element.cesium?.isBaseLayer()).toBe(false);
    expect(widget.scene.imageryLayers.get(0)).toBe(element.cesium);
  });

  it("covers all longitudes for a part that goes across 180 degrees, where CesiumJS would cut it", () => {
    for (const bounds of ["-20, 170, -10, 190", "-20, 170, -10, -170", "-20, -190, -10, -170"]) {
      expect(degrees(one(`url="a" bounds="${bounds}"`).provider().rectangle)).toEqual([
        -180, -20, 180, -10,
      ]);
    }
  });

  it("changes its opacity in place, and asks for a new frame", async () => {
    const { widget, element } = one(`url="a" opacity="0.5"`);
    const { cesium } = element;
    expect(cesium?.alpha).toBe(0.5);
    element.opacity = 0.2;
    expect(cesium?.alpha).toBe(0.2);
    expect(widget.scene.requestRender).toHaveBeenCalledTimes(2);
    element.removeAttribute("opacity");
    expect(cesium?.alpha).toBe(1);
    await settle();
    expect(element.cesium).toBe(cesium);
  });

  it("has a new layer for any other change, and destroys the old one", async () => {
    const { widget, element } = one(`url="a" opacity="0.5"`);
    const { cesium } = element;
    element.url = "b";
    element.maxZoom = 3;
    await settle();
    expect(cesium?.isDestroyed()).toBe(true);
    expect(urlsOf(widget)).toEqual(["b"]);
    expect(element.cesium?.alpha).toBe(0.5);
  });

  it("leaves with its element", () => {
    const { widget, element } = one(`url="a"`);
    const { cesium } = element;
    widget.scene.requestRender.mockClear();
    element.remove();
    expect(cesium?.isDestroyed()).toBe(true);
    expect(widget.scene.imageryLayers.length).toBe(0);
    expect(widget.scene.requestRender).toHaveBeenCalledTimes(1);
  });
});

describe("the order of the layers", () => {
  it("is that of the page, with the last one on top", async () => {
    const { map, widget } = show(
      `<cesium-map>${tile("a")}<p></p><cesium-tile-layer id="late"></cesium-tile-layer>${tile("c")}</cesium-map>`,
    );
    expect(urlsOf(widget)).toEqual(["a", "c"]);
    layerAt("#late").url = "b";
    expect(urlsOf(widget)).toEqual(["a", "b", "c"]);

    map.append(layerAt("#a"));
    expect(urlsOf(widget)).toEqual(["b", "c", "a"]);
    map.prepend(layerAt("#c"));
    expect(urlsOf(widget)).toEqual(["c", "b", "a"]);

    layerAt("#late").url = "new";
    await settle();
    expect(urlsOf(widget)).toEqual(["c", "new", "a"]);
  });

  it("leaves the layers of the app where they are", () => {
    const { map, widget } = show(`<cesium-map>${tile("a")}${tile("c")}</cesium-map>`);
    const { imageryLayers } = widget.scene;
    imageryLayers.addImageryProvider(new UrlTemplateImageryProvider({ url: "top" }));
    imageryLayers.addImageryProvider(new UrlTemplateImageryProvider({ url: "base" }), 0);
    const added = Object.assign(new TileLayerElement(), { url: "b" });
    map.insertBefore(added, layerAt("#c"));
    expect(urlsOf(widget)).toEqual(["base", "a", "b", "c", "top"]);
    const first = Object.assign(new TileLayerElement(), { url: "first" });
    map.prepend(first);
    expect(urlsOf(widget)).toEqual(["base", "first", "a", "b", "c", "top"]);
  });

  it("does not count a layer that the app has taken out", () => {
    const { map, widget } = show(`<cesium-map>${tile("a")}${tile("b")}</cesium-map>`);
    const { cesium } = layerAt("#b");
    if (cesium) widget.scene.imageryLayers.remove(cesium);
    const added = Object.assign(new TileLayerElement(), { url: "c" });
    map.append(added);
    expect(urlsOf(widget)).toEqual(["a", "c"]);
    layerAt("#b").remove();
    expect(urlsOf(widget)).toEqual(["a", "c"]);
  });

  it("is kept on another globe, and when the map comes back", async () => {
    const { map, widget } = show(`<cesium-map>${tile("a")}${tile("b")}</cesium-map>`);
    const before = [layerAt("#a").cesium, layerAt("#b").cesium];
    map.remove();
    expect(before.map((layer) => layer?.isDestroyed())).toEqual([true, true]);
    document.body.append(map);
    expect(widgets).toHaveLength(2);
    expect(widget.isDestroyed()).toBe(true);
    expect(widgets.slice(1).map(urlsOf)).toEqual([["a", "b"]]);

    document.body.append(document.createElement("cesium-map"));
    document.querySelector("cesium-map:last-child")?.append(layerAt("#b"));
    await settle();
    expect(widgets.slice(1).map(urlsOf)).toEqual([["a"], ["b"]]);
  });

  it("does without a map that has no globe", () => {
    const { widget, element } = one("");
    widget.scene.globe = undefined;
    element.url = "a";
    expect(element.cesium).toBeUndefined();
  });
});
