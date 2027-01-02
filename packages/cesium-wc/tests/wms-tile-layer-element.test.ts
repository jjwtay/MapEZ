// @vitest-environment jsdom
import type * as Cesium from "cesium";
import {
  Cartesian2,
  Cartesian3,
  EllipsoidTerrainProvider,
  GeographicTilingScheme,
  Math as CesiumMath,
  OrthographicOffCenterFrustum,
  type Rectangle,
  Request,
  Resource,
  SceneMode,
  TrustedServers,
  WebMercatorTilingScheme,
} from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type LayerFeature,
  type LayerHitEvent,
  ServerTileLayerElement,
  TileLayerElement,
  WMSTileLayerElement,
} from "../src/index.js";
import type { CesiumElements } from "../src/react.js";
import { click, pointer } from "./events.js";
import { widgets } from "./fake-widget.js";
import { layerAt, settle, show } from "./helpers.js";
import { load, parametersOf, useImages } from "./images.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

const FEATURE = { type: "Feature", id: "roads.1", properties: { name: "A1" } };
const request = vi.fn<typeof fetch>();
const answer = (...features: readonly unknown[]) =>
  request.mockImplementation(async () => Response.json({ type: "FeatureCollection", features }));

beforeEach(() => {
  widgets.length = 0;
  request.mockReset();
  answer(FEATURE);
  vi.stubGlobal("fetch", request);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const URL_AND_LAYERS = `url="https://wms.example/ows" layers="roads"`;

/** A map that looks at 46.8, 8.2 with a WMS layer on top of another one. */
function one(attributes = URL_AND_LAYERS) {
  const shown = show(
    `<cesium-map><cesium-tile-layer id="below" url="below"></cesium-tile-layer><cesium-wms-tile-layer id="wms" ${attributes}></cesium-wms-tile-layer></cesium-map>`,
  );
  shown.widget.lookAt(46.8, 8.2);
  const found = layerAt("#wms");
  if (!(found instanceof WMSTileLayerElement)) throw new Error("Expected a WMS layer");
  const element: WMSTileLayerElement = found;
  return { ...shown, element, canvas: shown.widget.canvas };
}

const degrees = ({ west, south, east, north }: Rectangle) =>
  [west, south, east, north].map((angle) => Math.round(CesiumMath.toDegrees(angle) * 1e6) / 1e6);

/** What the server was asked last. */
const asked = () => parametersOf(String(request.mock.lastCall?.[0]));

describe("<cesium-wms-tile-layer>", () => {
  it("shows an image of the server for each tile of the globe", async () => {
    const { urls } = useImages();
    const { widget, element } = one(`${URL_AND_LAYERS} attribution="&copy; <b>Roads</b>"`);
    const layer = element.cesium;
    expect(widget.scene.imageryLayers.get(1)).toBe(layer);
    const provider = layer?.imageryProvider;
    expect(provider).toMatchObject({ tileWidth: 256, tileHeight: 256, maximumLevel: undefined });
    expect(provider?.tilingScheme).toBeInstanceOf(GeographicTilingScheme);
    expect(provider?.credit.html).toBe("© <b>Roads</b>");
    expect(await load(layer, [4, 1, 2])).toBe("image");
    expect(urls[0]).toMatch(/^https:\/\/wms\.example\/ows\?/);
    expect(parametersOf(urls[0])).toEqual({
      SERVICE: "WMS",
      VERSION: "1.1.1",
      REQUEST: "GetMap",
      LAYERS: "roads",
      STYLES: "",
      SRS: "EPSG:4326",
      BBOX: "0,0,45,45",
      WIDTH: "256",
      HEIGHT: "256",
      FORMAT: "image/jpeg",
    });
  });

  it("needs a url and layers", async () => {
    const { element } = one(`url="https://wms.example/ows"`);
    expect(element.cesium).toBeUndefined();
    element.layers = "roads";
    expect(element.cesium).toBeDefined();
    element.url = undefined;
    await settle();
    expect(element.cesium).toBeUndefined();
  });

  it("has the parameters of WMS as attributes, which replace the layer", async () => {
    const { urls } = useImages();
    const { element } = one(
      `${URL_AND_LAYERS} styles="night" transparent version="1.3.0" params='{"TIME": "2024-01-01"}'`,
    );
    await load(element.cesium, [4, 1, 2]);
    expect(parametersOf(urls[0])).toMatchObject({
      STYLES: "night",
      TRANSPARENT: "TRUE",
      FORMAT: "image/png",
      VERSION: "1.3.0",
      BBOX: "0,0,45,45",
      TIME: "2024-01-01",
    });
    const before = element.cesium;
    element.opacity = 0.5;
    expect(element.cesium).toBe(before);
    element.params = { TIME: "2025-01-01" };
    element.layers = "roads,rivers";
    element.format = "image/gif";
    await settle();
    expect(element.cesium).not.toBe(before);
    expect(element.cesium?.alpha).toBe(0.5);
    await load(element.cesium, [4, 1, 2]);
    expect(parametersOf(urls[1])).toMatchObject({
      LAYERS: "roads,rivers",
      STYLES: "night,",
      FORMAT: "image/gif",
      TIME: "2025-01-01",
    });
  });

  it("can be in web mercator, also by the name that Leaflet has for it", async () => {
    const { urls } = useImages();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { element } = one(`${URL_AND_LAYERS} crs="EPSG:3857"`);
    expect(element.cesium?.imageryProvider.tilingScheme).toBeInstanceOf(WebMercatorTilingScheme);
    await load(element.cesium, [1, 0, 1]);
    const [west = 1, south = 1, east, north] =
      parametersOf(urls[0])["BBOX"]?.split(",").map(Number) ?? [];
    expect([west, south]).toEqual([expect.closeTo(0, 6), expect.closeTo(0, 6)]);
    expect([east, north]).toEqual([expect.closeTo(20037508.34, 1), expect.closeTo(20037508.34, 1)]);
    for (const [name, crs] of [
      ["EPSG3857", "EPSG:3857"],
      ["EPSG4326", "EPSG:4326"],
      ["CRS:84", "CRS:84"],
      ["EPSG:28992", undefined],
    ] as const) {
      element.setAttribute("crs", name);
      expect(element.crs).toBe(crs);
    }
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("has the tiles of a part of the world and of some zooms", async () => {
    const { urls } = useImages();
    const { element } = one(
      `${URL_AND_LAYERS} bounds="45, 5, 48, 11" min-zoom="3" max-zoom="9" tile-size="512"`,
    );
    const provider = element.cesium?.imageryProvider;
    expect(provider).toMatchObject({ tileWidth: 512, tileHeight: 512, maximumLevel: 9 });
    expect(provider && degrees(provider.rectangle)).toEqual([5, 45, 11, 48]);
    expect(element.cesium?.isBaseLayer()).toBe(false);
    // From further away, there is nothing to see and nothing to load.
    expect(await load(element.cesium, [4, 1, 2])).toBe("empty");
    expect(urls).toEqual([]);
    expect(await load(element.cesium, [8, 3, 3])).toBe("image");
    expect(parametersOf(urls[0])).toMatchObject({ WIDTH: "512", HEIGHT: "512" });
  });

  it("takes one of several servers for each tile", async () => {
    const { urls } = useImages();
    const { element } = one(`url="https://{s}.wms.example/ows" layers="roads" subdomains="xy"`);
    await load(element.cesium, [4, 1, 2]);
    await load(element.cesium, [4, 2, 2]);
    await load(element.cesium, [4, 1, 2]);
    expect(urls.map((url) => new URL(url).host[0])).toEqual(["y", "x", "y"]);
  });

  it("loads its images as CesiumJS wants it", async () => {
    const images = useImages();
    const { element } = one();
    const own = new Request();
    await load(element.cesium, [4, 1, 2], own);
    expect(images.requests).toEqual([own]);
    // CesiumJS asks again when it has too many at once.
    vi.spyOn(Resource.prototype, "fetchImage").mockReturnValue(undefined);
    expect(await load(element.cesium, [4, 1, 2])).toBe("later");
  });

  it("says what is wrong for the image, since an error while drawing would stop the globe", async () => {
    useImages();
    const { element } = one(`url="https://wms.example/ows" layers="a" styles="b,c"`);
    await expect(load(element.cesium, [4, 1, 2])).rejects.toThrow("styles");
    const wrong = one(`url="https://" layers="a"`);
    await expect(load(wrong.element.cesium, [4, 1, 2])).rejects.toThrow(/url/i);
    // A promise, and not an error at once
    const asking = wrong.element.cesium?.imageryProvider.requestImage(4, 1, 2);
    expect(asking).toBeInstanceOf(Promise);
    await expect(asking).rejects.toThrow(/url/i);
  });
});

describe("a WMS layer with a listener for clicks", () => {
  it("asks the server about the image that is shown, and has the features as the hit", async () => {
    const { element, canvas } = one(`${URL_AND_LAYERS} styles="night" params='{"TIME": "2024"}'`);
    const hits: unknown[] = [];
    element.addEventListener("click", (event) => {
      expectTypeOf(event).toEqualTypeOf<LayerHitEvent<readonly LayerFeature[]>>();
      hits.push(event.hit);
    });
    click(canvas);
    expect(hits).toEqual([]);
    await settle();
    expect(hits).toEqual([
      [{ layer: "roads", id: "roads.1", properties: { name: "A1" }, source: FEATURE }],
    ]);
    // From 100 km, a pixel has 144 m, and CesiumJS shows tiles with up to twice as much.
    expect(asked()).toEqual({
      SERVICE: "WMS",
      VERSION: "1.1.1",
      REQUEST: "GetFeatureInfo",
      LAYERS: "roads",
      QUERY_LAYERS: "roads",
      STYLES: "night",
      SRS: "EPSG:4326",
      BBOX: "8.0859375,46.7578125,8.4375,47.109375",
      WIDTH: "256",
      HEIGHT: "256",
      FORMAT: "image/jpeg",
      TIME: "2024",
      INFO_FORMAT: "application/json",
      FEATURE_COUNT: "10",
      X: "83",
      Y: "225",
    });
  });

  it("lets the click go on when there is nothing", async () => {
    answer();
    const { map, widget, element, canvas } = one();
    widget.scene.cartesianToCanvasCoordinates.mockReturnValue(new Cartesian2(400, 300));
    const log: string[] = [];
    element.addEventListener("click", () => log.push("wms"));
    map.addEventListener("click", () => log.push("map"));
    click(canvas);
    await settle();
    expect(log).toEqual(["map"]);
    pointer(canvas, "pointermove");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("has options for what to ask, which keep the layer", async () => {
    const { element } = one(
      `url="https://wms.example/ows" layers="roads,rivers" version="1.3.0" query-layers="rivers" info-format="text/html" feature-count="3"`,
    );
    const layer = element.cesium;
    const readInfo = vi.fn<(text: string, type: string) => LayerFeature[]>(() => []);
    element.readInfo = readInfo;
    request.mockImplementation(
      async () => new Response("<p>River</p>", { headers: { "content-type": "text/html" } }),
    );
    expect(await element.featuresAt({ lat: 46.8, lng: 8.2 })).toEqual([]);
    expect(readInfo).toHaveBeenCalledWith("<p>River</p>", "text/html");
    expect(asked()).toMatchObject({
      QUERY_LAYERS: "rivers",
      INFO_FORMAT: "text/html",
      FEATURE_COUNT: "3",
      I: "83",
      J: "225",
    });
    element.infoFormat = "text/plain";
    element.queryLayers = "roads";
    element.featureCount = 1;
    await settle();
    expect(element.cesium).toBe(layer);
  });

  it("asks without a click, until it is stopped, and with the cookies of a trusted server", async () => {
    const { element } = one();
    const stop = new AbortController();
    const features = await element.featuresAt({ lat: 46.8, lng: 8.2 }, { signal: stop.signal });
    expectTypeOf(features).toEqualTypeOf<readonly LayerFeature[]>();
    expect(features).toHaveLength(1);
    expect(request.mock.lastCall?.[1]).toEqual({ signal: stop.signal });
    TrustedServers.add("wms.example", 443);
    await element.featuresAt({ lat: 46.8, lng: 8.2 });
    TrustedServers.remove("wms.example", 443);
    expect(request.mock.lastCall?.[1]).toEqual({ credentials: "include" });
    request.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(element.featuresAt({ lat: 46.8, lng: 8.2 })).rejects.toThrow("Failed to fetch");
  });

  it("does not ask where the layer shows nothing", async () => {
    const { widget, element } = one(`${URL_AND_LAYERS} bounds="45, 5, 48, 11" min-zoom="5"`);
    expect(await element.featuresAt({ lat: 46.8, lng: 12 })).toEqual([]);
    widget.lookAt(46.8, 8.2, 5_000_000);
    expect(await element.featuresAt({ lat: 46.8, lng: 8.2 })).toEqual([]);
    expect(request).not.toHaveBeenCalled();
    widget.lookAt(46.8, 8.2, 1_000_000);
    expect(await element.featuresAt({ lat: 46.8, lng: 8.2 })).toHaveLength(1);
    element.remove();
    expect(await element.featuresAt({ lat: 46.8, lng: 8.2 })).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("is a class to extend", () => {
    expect(WMSTileLayerElement.prototype).toBeInstanceOf(ServerTileLayerElement);
    expect(WMSTileLayerElement.prototype).toBeInstanceOf(TileLayerElement);
    class Roads extends WMSTileLayerElement<string> {
      override async hitTest(): Promise<string> {
        return "road";
      }
    }
    expectTypeOf<Parameters<NonNullable<Roads["onclick"]>>[0]>().toExtend<Event>();
    expectTypeOf<CesiumElements["cesium-wms-tile-layer"]["layers"]>().toEqualTypeOf<
      string | undefined
    >();
  });
});

/** How wide the image is that the server was asked about, in the units of its system. */
async function widthAt(element: WMSTileLayerElement, lat = 46.8, lng = 8.2): Promise<number> {
  await element.featuresAt({ lat, lng });
  const [west = 0, , east = 0] = asked()["BBOX"]?.split(",").map(Number) ?? [];
  return east - west;
}

describe("the image that is asked about", () => {
  it.each([
    [3000, 14],
    [100_000, 9],
    [1_000_000, 5],
    [2_000_000, 4],
  ])("is that which CesiumJS shows from %i m, of zoom %i", async (height, zoom) => {
    const { widget, element } = one();
    widget.lookAt(46.8, 8.2, height);
    expect(await widthAt(element)).toBe(180 / 2 ** zoom);
  });

  it("is of a lower zoom far away from the camera, and with less exact ground", async () => {
    const { widget, element } = one();
    widget.lookAt(46.8, 8.2, 3000);
    expect(await widthAt(element, 49.8)).toBe(180 / 2 ** 7);
    widget.lookAt(46.8, 8.2);
    if (widget.scene.globe) widget.scene.globe.maximumScreenSpaceError = 8;
    expect(await widthAt(element)).toBe(180 / 2 ** 7);
  });

  it("has more degrees with larger tiles, and the last zoom if there are no more", async () => {
    const { element } = one(`${URL_AND_LAYERS} tile-size="512"`);
    expect(await widthAt(element)).toBe(180 / 2 ** 8);
    expect(await widthAt(one(`${URL_AND_LAYERS} max-zoom="4"`).element)).toBe(180 / 2 ** 4);
  });

  it("is of web mercator, where pixels are smaller away from the equator", async () => {
    const { widget, element } = one(`${URL_AND_LAYERS} crs="EPSG:3857"`);
    const WORLD = 40075016.68;
    expect(WORLD / (await widthAt(element))).toBeCloseTo(2 ** 9, 3);
    widget.lookAt(1, 8.2);
    expect(WORLD / (await widthAt(element, 1))).toBeCloseTo(2 ** 10, 3);
    request.mockClear();
    expect(await element.featuresAt({ lat: 89, lng: 0 })).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });

  it("is none where the ground ends before the images", async () => {
    const { widget, element } = one();
    widget.lookAt(88, 8.2);
    expect(await element.featuresAt({ lat: 88, lng: 8.2 })).toHaveLength(1);
    const tilingScheme = new WebMercatorTilingScheme();
    widget.scene.globe!.terrainProvider = new EllipsoidTerrainProvider({ tilingScheme });
    expect(await element.featuresAt({ lat: 88, lng: 8.2 })).toEqual([]);
  });

  it("is known on a flat map too, but not while it turns into one", async () => {
    const { widget, element } = one();
    const frustum = new OrthographicOffCenterFrustum();
    Object.assign(frustum, { left: -4e6, right: 4e6, bottom: -3e6, top: 3e6, near: 1, far: 1e8 });
    widget.scene.mode = SceneMode.SCENE2D;
    widget.camera.frustum = frustum as unknown as Cesium.PerspectiveFrustum;
    expect(await widthAt(element)).toBe(180 / 2 ** 2);
    request.mockClear();
    widget.scene.mode = SceneMode.MORPHING;
    expect(await element.featuresAt({ lat: 46.8, lng: 8.2 })).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });

  it("is that at a place on the other side of 180 degrees too", async () => {
    const { widget, element } = one();
    widget.camera.setView({ destination: Cartesian3.fromDegrees(-179.9, 10, 100_000) });
    await element.featuresAt({ lat: 10, lng: 180.1 });
    expect(asked()["BBOX"]?.split(",")[0]).toBe("-180");
  });
});
