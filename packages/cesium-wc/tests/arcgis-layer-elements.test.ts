// @vitest-environment jsdom
import { pointIn } from "@mapez/client-core";
import type * as Cesium from "cesium";
import {
  Cartesian2,
  type Credit,
  GeographicTilingScheme,
  Math as CesiumMath,
  type Rectangle,
  RequestScheduler,
  WebMercatorTilingScheme,
} from "cesium";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISImageLayerElement,
  ArcGISMapLayerElement,
  ArcGISServiceLayerElement,
  ImageryLayerElement,
  type LayerFeature,
  type LayerHitEvent,
  type PixelValue,
} from "../src/index.js";
import type { CesiumElements } from "../src/react.js";
import {
  answers,
  asked,
  asks,
  bitmaps,
  DEGREES_INFO,
  IMAGE,
  last,
  MAP,
  png,
  refusal,
  TILE_INFO,
  useArcGIS,
} from "./arcgis-server.js";
import { click } from "./events.js";
import { widgets } from "./fake-widget.js";
import { settle, show } from "./helpers.js";
import { load } from "./images.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

const ROADS = {
  capabilities: "Map,Query,Data",
  copyrightText: "Roads & more",
  layers: [
    { id: 0, name: "Traffic", subLayerIds: null, minScale: 0, maxScale: 0 },
    { id: 1, name: "Jams", subLayerIds: null, minScale: 0, maxScale: 0 },
  ],
};
const HEIGHTS = { capabilities: "Image", bandNames: ["Height", "Slope"] };
const results = [{ layerId: 0, layerName: "Traffic", attributes: { objectid: 7, kind: "jam" } }];

useArcGIS({
  MapServer: () => ROADS,
  ImageServer: () => HEIGHTS,
  tile: png,
  export: png,
  exportImage: png,
  identify: () => ({ results }),
});

beforeEach(() => {
  widgets.length = 0;
});

/** Has ready-made tiles. */
const tiled = (tileInfo: object = TILE_INFO, more: object = {}) => {
  answers["MapServer"] = () => ({ ...ROADS, singleFusedMapCache: true, tileInfo, ...more });
};

const PLACE = { lat: 46.8, lng: 8.2 };
const tagOf = { map: "cesium-arcgis-map-layer", image: "cesium-arcgis-image-layer" } as const;
const urlOf = { map: MAP, image: IMAGE } as const;

/** A map that looks at a place with a layer, before the server has answered. */
function start<K extends keyof typeof tagOf>(kind: K, more = "", before = "") {
  const tag = tagOf[kind];
  const shown = show(
    `<cesium-map>${before}<${tag} url="${urlOf[kind]}" ${more}></${tag}></cesium-map>`,
  );
  shown.widget.lookAt(PLACE.lat, PLACE.lng);
  const found = document.querySelector(tag);
  if (!found) throw new Error("Expected a layer");
  return {
    ...shown,
    element: found as HTMLElementTagNameMap[(typeof tagOf)[K]],
    canvas: shown.widget.canvas,
  };
}

const whenReady = (element: ArcGISServiceLayerElement) =>
  vi.waitFor(() => {
    const layer = element.cesium;
    if (!layer?.ready) throw new Error("The layer is not ready");
    return layer;
  });

/** The same after the answer. */
async function one<K extends keyof typeof tagOf>(kind: K, more = "", before = "") {
  const shown = start(kind, more, before);
  return { ...shown, layer: await whenReady(shown.element) };
}

declare global {
  interface HTMLElementTagNameMap {
    "cesium-arcgis-map-layer": ArcGISMapLayerElement;
    "cesium-arcgis-image-layer": ArcGISImageLayerElement;
  }
}

const degrees = ({ west, south, east, north }: Rectangle) =>
  [west, south, east, north].map((angle) => Math.round(CesiumMath.toDegrees(angle) * 1e4) / 1e4);

const creditOf = (credit: Credit | undefined) => credit?.html;

describe("the elements for services of ArcGIS", () => {
  it("are registered with the others, and have types for what they give", () => {
    expect(customElements.get("cesium-arcgis-map-layer")).toBe(ArcGISMapLayerElement);
    expect(customElements.get("cesium-arcgis-image-layer")).toBe(ArcGISImageLayerElement);
    expect(ArcGISMapLayerElement.prototype).toBeInstanceOf(ArcGISServiceLayerElement);
    expect(ArcGISImageLayerElement.prototype).toBeInstanceOf(ImageryLayerElement);
    expectTypeOf<ArcGISImageLayerElement["valueAt"]>().returns.resolves.toEqualTypeOf<
      PixelValue | undefined
    >();
    expectTypeOf<CesiumElements["cesium-arcgis-map-layer"]["tolerance"]>().toEqualTypeOf<
      number | undefined
    >();
  });

  it("need a url", async () => {
    const { element } = start("map");
    element.removeAttribute("url");
    await settle();
    expect(element.cesium).toBeUndefined();
    element.url = MAP;
    expect(element.cesium).toBeDefined();
  });
});

describe("ready-made tiles", () => {
  it("are shown when the globe has such tiles, upside down as WebGL wants them", async () => {
    tiled();
    const { widget, layer } = await one("map");
    const provider = layer.imageryProvider;
    expect(provider).toMatchObject({ tileWidth: 256, tileHeight: 256, maximumLevel: 11 });
    expect(provider.tilingScheme).toBeInstanceOf(WebMercatorTilingScheme);
    expect(creditOf(provider.credit)).toBe("Roads &amp; more");
    widget.scene.requestRender.mockClear();
    expect(await load(layer, [4, 2, 3])).toBe("image");
    expect(asked("tile").map(({ url }) => url.href)).toEqual([`${MAP}/tile/3/2/4`]);
    // Without it, clear edges of images would be dark.
    expect(bitmaps).toEqual([{ imageOrientation: "flipY", premultiplyAlpha: "none" }]);
    // CesiumJS does not see requests that are not its own.
    expect(widget.scene.requestRender).toHaveBeenCalled();
  });

  it("can be in degrees, and larger", async () => {
    tiled(DEGREES_INFO);
    const { layer } = await one("map");
    expect(layer.imageryProvider).toMatchObject({ tileWidth: 512, maximumLevel: 7 });
    expect(layer.imageryProvider.tilingScheme).toBeInstanceOf(GeographicTilingScheme);
    await load(layer, [4, 2, 2]);
    expect(asked("tile").map(({ url }) => url.pathname.split("/tile")[1])).toEqual(["/2/2/4"]);
  });

  it("are only asked for where the service is, and where bounds say", async () => {
    const [west, south] = pointIn("EPSG:3857", { lat: 45, lng: 5 });
    const [east, north] = pointIn("EPSG:3857", { lat: 48, lng: 11 });
    const spatialReference = { wkid: 102100 };
    const fullExtent = { xmin: west, ymin: south, xmax: east, ymax: north, spatialReference };
    tiled(TILE_INFO, { fullExtent });
    const { element, layer } = await one("map");
    expect(degrees(layer.imageryProvider.rectangle)).toEqual([5, 45, 11, 48]);
    expect(layer.isBaseLayer()).toBe(false);
    element.bounds = [
      [46, 6],
      [47, 7],
    ];
    await settle();
    expect(degrees((await whenReady(element)).imageryProvider.rectangle)).toEqual([6, 46, 7, 47]);
  });

  it("are left out before min-zoom, and larger after max-zoom", async () => {
    tiled();
    const { layer } = await one("map", `min-zoom="4" max-zoom="8"`);
    expect(layer.imageryProvider.maximumLevel).toBe(8);
    expect(await load(layer, [4, 2, 3])).toBe("empty");
    expect(asked("tile")).toEqual([]);
    expect(await load(layer, [4, 2, 4])).toBe("image");
  });

  it("are not used when the globe cannot show them", async () => {
    tiled({ ...TILE_INFO, cols: 512 });
    const { layer } = await one("map");
    await load(layer, [4, 2, 3]);
    tiled({ ...TILE_INFO, spatialReference: { wkid: 28992 } });
    const other = await one("map");
    await load(other.layer, [4, 2, 3]);
    expect(asks.map(({ path }) => path)).toEqual(["MapServer", "export", "MapServer", "export"]);
  });
});

describe("images", () => {
  it("are asked for by tile of the globe when there are no ready-made ones", async () => {
    const { layer } = await one("map");
    expect(layer.imageryProvider.tilingScheme).toBeInstanceOf(GeographicTilingScheme);
    expect(await load(layer, [4, 2, 3])).toBe("image");
    expect(last("export")).toEqual({
      bbox: "-90,22.5,-67.5,45",
      bboxSR: "4326",
      imageSR: "4326",
      size: "256,256",
      format: "png32",
      dpi: "96",
      transparent: "true",
      f: "image",
    });
  });

  it("have the layers, the format and the parameters that are asked for", async () => {
    tiled();
    const { layer } = await one(
      "map",
      `layers="Jams, 0" format="jpg" transparent="false" params='{"time": 5}' attribution="<b>Mine</b>"`,
    );
    await load(layer, [0, 0, 0]);
    expect(last("export")).toMatchObject({
      layers: "show:1,0",
      format: "jpg",
      transparent: "false",
      time: "5",
    });
    expect(creditOf(layer.imageryProvider.credit)).toBe("<b>Mine</b>");
  });

  it("can be in web mercator, and larger", async () => {
    const { layer } = await one("map", `crs="EPSG:3857" tile-size="512"`);
    expect(layer.imageryProvider.tilingScheme).toBeInstanceOf(WebMercatorTilingScheme);
    await load(layer, [1, 0, 1]);
    expect(last("export")).toMatchObject({ bboxSR: "3857", imageSR: "3857", size: "512,512" });
    const [west, south] = (last("export")["bbox"] ?? "").split(",").map(Number);
    expect([west, south]).toEqual([0, 0]);
  });

  it("are none when no layer is shown", async () => {
    const { element, layer } = await one("map", `layers=""`);
    expect(await load(layer, [4, 2, 3])).toBe("empty");
    expect(await element.featuresAt(PLACE)).toEqual([]);
    expect(asks.map(({ path }) => path)).toEqual(["MapServer"]);
  });

  it("show data of an image service with a function and bands", async () => {
    const { element, layer } = await one("image", `raster-function="Hillshade" bands="Slope,0"`);
    await load(layer, [4, 2, 3]);
    expect(last("exportImage")).toMatchObject({
      format: "jpgpng",
      renderingRule: `{"rasterFunction":"Hillshade"}`,
      bandIds: "1,0",
    });
    element.rasterFunction = undefined;
    await settle();
    await load(await whenReady(element), [4, 2, 3]);
    expect(last("exportImage")).not.toHaveProperty("renderingRule");
    // What the service says about itself is known already.
    expect(asked("ImageServer")).toHaveLength(1);
  });

  it("keep the layer for another opacity and for what is asked", async () => {
    const { element, layer } = await one("map");
    element.opacity = 0.5;
    element.queryLayers = "top";
    element.tolerance = 5;
    await settle();
    expect(element.cesium).toBe(layer);
    expect(layer.alpha).toBe(0.5);
  });

  it("are not asked for all at once", async () => {
    const answering: (() => void)[] = [];
    answers["export"] = () =>
      new Promise((resolve) => {
        answering.push(() => resolve(png()));
      });
    const { layer } = await one("map");
    const ask = (x: number) => layer.imageryProvider.requestImage(x, 2, 4);
    const most = RequestScheduler.maximumRequestsPerServer;
    const asking = Array.from({ length: most }, (_, x) => ask(x));
    expect(asking.every((image) => image !== undefined)).toBe(true);
    // CesiumJS asks again then.
    expect(ask(most)).toBeUndefined();
    await vi.waitFor(() => expect(answering).toHaveLength(most));
    answering[0]?.();
    await asking[0];
    await settle();
    expect(ask(most)).toBeDefined();
  });

  it("have an error when the server does", async () => {
    answers["export"] = () => refusal(500, "Out of ink");
    const { layer } = await one("map");
    await expect(load(layer, [4, 2, 3])).rejects.toThrow("Out of ink (500)");
  });
});

describe("a service that is not there", () => {
  it("is an error in the console, and is asked again for other options", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    answers["MapServer"] = () => refusal(400, "Nothing here");
    const { element } = start("map");
    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining("Nothing here (400)") }),
      ),
    );
    answers["MapServer"] = () => ROADS;
    element.format = "jpg";
    await settle();
    await whenReady(element);
    expect(asked("MapServer")).toHaveLength(2);
  });

  it("is an error for the listeners of the layer, as is a wrong name", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { element } = start("map", `layers="Rivers"`);
    const listener = vi.fn<(error: unknown) => void>();
    element.cesium?.errorEvent.addEventListener(listener);
    await vi.waitFor(() =>
      expect(listener).toHaveBeenCalledWith(new Error('The ArcGIS service has no layer "Rivers"')),
    );
    expect(error).not.toHaveBeenCalled();
  });

  it("is nothing any more once the element is gone", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    answers["MapServer"] = () => refusal(400);
    const { element, widget } = start("map");
    element.remove();
    await settle();
    await settle();
    expect(asked("MapServer")).toHaveLength(1);
    expect(widget.scene.imageryLayers.length).toBe(0);
    expect(error).not.toHaveBeenCalled();
  });

  it("does not fail for images that are not needed any more", async () => {
    answers["export"] = () => new Promise(() => {});
    const { element, layer } = await one("map");
    const loading = load(layer, [4, 2, 3]);
    await vi.waitFor(() => expect(asked("export")).toHaveLength(1));
    element.remove();
    expect(asked("export")[0]?.init.signal?.aborted).toBe(true);
    expect(await loading).toBe("empty");
  });
});

describe("clicks on a map service", () => {
  it("ask for features as the globe shows them", async () => {
    const { element, canvas } = await one("map", `layers="Traffic,Jams" tolerance="5"`);
    const hits: unknown[] = [];
    element.addEventListener("click", (event) => {
      expectTypeOf(event).toEqualTypeOf<LayerHitEvent<readonly LayerFeature[]>>();
      hits.push(event.hit);
    });
    click(canvas);
    await settle();
    await settle();
    expect(hits).toEqual([
      [{ layer: "Traffic", id: 7, properties: results[0]?.attributes, source: results[0] }],
    ]);
    const asking = last("identify");
    expect(asking).toMatchObject({ sr: "4326", tolerance: "5", layers: "all:0,1" });
    const [lng = 0, lat = 0] = (asking["geometry"] ?? "").split(",").map(Number);
    expect([lng, lat]).toEqual([expect.closeTo(8.2, 2), expect.closeTo(46.8, 2)]);
    // That of the images that the globe shows from there, of level 9
    expect(Number(asking["maxAllowableOffset"])).toBe(180 / 256 / 2 ** 9);
  });

  it("go by the ready-made tiles too", async () => {
    tiled();
    const { element } = await one("map", `query-layers="top"`);
    expect(await element.featuresAt(PLACE)).toHaveLength(1);
    expect(last("identify")).toMatchObject({ sr: "3857", layers: "visible" });
    expect(Number(last("identify")["maxAllowableOffset"])).toBeCloseTo(156543.0339 / 2 ** 9, 3);
    element.queryLayers = "Jams";
    await element.featuresAt(PLACE);
    expect(last("identify")).toMatchObject({ layers: "all:1" });
  });

  it("find nothing where nothing is shown, or when the service cannot say", async () => {
    const { element } = await one("map", `min-zoom="12"`);
    expect(await element.featuresAt(PLACE)).toEqual([]);
    answers["MapServer"] = () => ({ ...ROADS, capabilities: "Map" });
    const other = await one("map");
    expect(await other.element.featuresAt(PLACE)).toEqual([]);
    expect(await start("map").element.featuresAt(PLACE)).toEqual([]);
    expect(asked("identify")).toEqual([]);
  });

  it("can be stopped, and have the errors of the server", async () => {
    const { element } = await one("map");
    const { signal } = new AbortController();
    await element.featuresAt(PLACE, { signal });
    expect(asked("identify")[0]?.init.signal).toBe(signal);
    answers["identify"] = () => refusal(500, "Broken");
    await expect(element.featuresAt(PLACE)).rejects.toThrow("Broken (500)");
  });
});

describe("clicks on an image service", () => {
  it("ask for the value of the pixel", async () => {
    answers["identify"] = () => ({ value: "1234.5" });
    const { element, canvas } = await one("image", `raster-function="Hillshade"`);
    const hits: unknown[] = [];
    element.addEventListener("click", (event) => {
      expectTypeOf(event).toEqualTypeOf<LayerHitEvent<PixelValue>>();
      hits.push(event.hit.value);
    });
    click(canvas);
    await settle();
    await settle();
    expect(hits).toEqual([1234.5]);
    expect(last("identify")).not.toHaveProperty("renderingRule");
    element.queryRasterFunction = "Slope";
    expect(await element.valueAt(PLACE)).toMatchObject({ value: 1234.5 });
    expect(last("identify")).toMatchObject({ renderingRule: `{"rasterFunction":"Slope"}` });
  });

  it("go on where there is no data", async () => {
    answers["identify"] = () => ({ value: "NoData" });
    const { map, widget, element, canvas } = await one("image");
    widget.scene.cartesianToCanvasCoordinates.mockReturnValue(new Cartesian2(400, 300));
    const heard: string[] = [];
    element.addEventListener("click", () => heard.push("layer"));
    map.addEventListener("click", () => heard.push("map"));
    click(canvas);
    await settle();
    await settle();
    expect(heard).toEqual(["map"]);
    expect(await element.valueAt(PLACE)).toBeUndefined();
  });
});
