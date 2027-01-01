// @vitest-environment jsdom
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ArcGISImageLayerElement,
  ArcGISLayerElement,
  ArcGISMapLayerElement,
  InteractiveLayerElement,
  type PixelValue,
  PopupElement,
} from "../src/index.js";
import {
  PIXEL,
  TILE_INFO,
  answers,
  asked,
  asks,
  drawImage,
  drawnAt,
  last,
  log,
  mountLayer,
  numbers,
  png,
  tilesIn,
  useArcGIS,
  wait,
} from "./arcgis-server.js";
import { query } from "./helpers.js";

const SERVICE = "https://gis.example/rest/services/Height/ImageServer";

const DYNAMIC = {
  capabilities: "Image,Metadata,Catalog",
  copyrightText: "Heights of X & Co",
  bandCount: 4,
  bandNames: ["Blue", "Green", "Red", "Near infrared"],
  maxImageWidth: 4096,
  maxImageHeight: 4096,
};

const CACHED = {
  ...DYNAMIC,
  singleFusedMapCache: true,
  tileInfo: { ...TILE_INFO, format: "Mixed" },
};

/** What a service answers for a pixel. */
const pixel = (value: string) => ({ objectId: 0, name: "Pixel", value, properties: null });

useArcGIS({
  ImageServer: () => DYNAMIC,
  exportImage: png,
  identify: () => pixel("NoData"),
});

const setup = (attributes = "", options = {}) =>
  mountLayer<ArcGISImageLayerElement>(
    ArcGISImageLayerElement,
    `url="${SERVICE}" ${attributes}`,
    options,
  );

/** Collects the hits of a layer. */
function hitsOf(layer: ArcGISImageLayerElement): PixelValue[] {
  const hits: PixelValue[] = [];
  layer.addEventListener("click", ({ hit }) => hits.push(hit));
  return hits;
}

/** The raster function of the last request. */
const ruleOf = (path: string): unknown => JSON.parse(last(path)["renderingRule"] ?? "");

describe("<leaflet-arcgis-image-layer>", () => {
  it("is a layer that needs a url", async () => {
    const { layer } = await setup();
    expect(customElements.get("leaflet-arcgis-image-layer")).toBe(ArcGISImageLayerElement);
    expect(layer).toBeInstanceOf(ArcGISLayerElement);
    expect(layer).toBeInstanceOf(InteractiveLayerElement);
    expect(new ArcGISMapLayerElement()).toBeInstanceOf(ArcGISLayerElement);
    layer.url = undefined;
    await wait();
    expect(layer.leaflet).toBeUndefined();
  });

  it("asks what the service is, and then for one image of the whole view", async () => {
    const { map } = await setup();
    expect(asks.map(({ url }) => url.pathname)).toEqual([
      "/rest/services/Height/ImageServer",
      "/rest/services/Height/ImageServer/exportImage",
    ]);
    const { bbox, ...parameters } = last("exportImage");
    expect(parameters).toEqual({
      bboxSR: "3857",
      imageSR: "3857",
      size: "240,120",
      format: "jpgpng",
      f: "image",
    });
    for (const [index, pixels] of [-120, -60, 120, 60].entries()) {
      expect(numbers(bbox)[index]).toBeCloseTo(pixels * PIXEL, 2);
    }
    expect(drawnAt()).toEqual([[-20, -10, 240, 120]]);
    expect(map.attributionControl?.getContainer()?.textContent).toContain("X & Co");
  });

  it("shows the function that it is given, by name or as a rule", async () => {
    const { layer } = await setup(`raster-function="Slope Map"`);
    const { leaflet } = layer;
    expect(ruleOf("exportImage")).toEqual({ rasterFunction: "Slope Map" });
    const hillshade = { rasterFunction: "Hillshade", rasterFunctionArguments: { Azimuth: 90 } };
    layer.rasterFunction = ` ${JSON.stringify(hillshade)}`;
    await wait();
    expect(ruleOf("exportImage")).toEqual(hillshade);
    expect(layer.leaflet).toBe(leaflet);
    expect(asked("ImageServer")).toHaveLength(1);
  });

  it("shows the bands that it is given, by number or name", async () => {
    const { layer, errors } = await setup(`bands="Near infrared, Red,1"`);
    const { leaflet } = layer;
    expect(last("exportImage")["bandIds"]).toBe("3,2,1");
    layer.bands = "";
    await wait();
    expect(last("exportImage")).not.toHaveProperty("bandIds");
    expect(errors).toEqual([]);
    layer.bands = "Violet";
    await wait();
    expect(errors).toEqual([expect.stringContaining(`no band "Violet"`)]);
    expect(asked("exportImage")).toHaveLength(2);
    expect(layer.leaflet).toBe(leaflet);
  });

  it("knows the numbers of bands that have no names", async () => {
    answers["ImageServer"] = () => ({ ...DYNAMIC, bandNames: undefined });
    await setup(`bands="2,0"`);
    expect(last("exportImage")["bandIds"]).toBe("2,0");
  });

  it("sends other parameters along, also for clicks", async () => {
    const { layer, click } = await setup(`format="png32" params='{"time": "2024"}'`);
    hitsOf(layer);
    await click();
    expect(last("exportImage")).toMatchObject({ format: "png32", time: "2024" });
    expect(last("identify")["time"]).toBe("2024");
  });

  it("has the options of each ArcGIS layer", async () => {
    const { pane, layer, map } = await setup(`opacity="0.5" z-index="7" max-zoom="3"`);
    const own = pane.firstElementChild;
    if (!(own instanceof HTMLElement)) throw new Error("Expected an element");
    expect(own.style).toMatchObject({ opacity: "0.5", zIndex: "7", pointerEvents: "none" });
    const { leaflet } = layer;
    layer.opacity = 1;
    expect(own.style.opacity).toBe("1");
    expect(layer.leaflet).toBe(leaflet);
    map.setZoom(4, { animate: false });
    await wait();
    expect(asked("exportImage")).toHaveLength(1);
  });
});

describe("an ArcGIS image layer with ready-made tiles", () => {
  it("shows the tiles, unless they are not what is asked for", async () => {
    answers["ImageServer"] = () => CACHED;
    const { layer, pane } = await setup();
    expect(tilesIn(pane)).toHaveLength(4);
    expect(tilesIn(pane)).toContain("/tile/3/3/4");
    expect(asked("exportImage")).toEqual([]);
    const different = [
      () => (layer.rasterFunction = "Slope Map"),
      () => (layer.bands = "2,1,0"),
      () => (layer.params = { time: "2024" }),
    ];
    const check = async ([change, ...rest]: typeof different): Promise<void> => {
      if (!change) return;
      change();
      await wait();
      expect(tilesIn(pane)).toEqual([]);
      layer.rasterFunction = undefined;
      layer.bands = undefined;
      layer.params = undefined;
      await wait();
      expect(tilesIn(pane)).toHaveLength(4);
      await check(rest);
    };
    await check(different);
    expect(asked("exportImage")).toHaveLength(3);
  });

  it("asks for images when the tiles are data and not images", async () => {
    answers["ImageServer"] = () => ({ ...CACHED, tileInfo: { ...TILE_INFO, format: "LERC" } });
    const { pane } = await setup();
    expect(tilesIn(pane)).toEqual([]);
    expect(asked("exportImage")).toHaveLength(1);
  });
});

describe("the clicks of an ArcGIS image layer", () => {
  it("asks the server, and has the value of the pixel as the hit", async () => {
    answers["identify"] = () => pixel("2294.1");
    const { layer, click } = await setup(`raster-function="Slope Map"`);
    const hits = hitsOf(layer);
    await click();
    const { geometry, pixelSize, ...parameters } = last("identify");
    // Without the function that it shows, since the data itself is of more use than a color.
    expect(parameters).toEqual({
      geometryType: "esriGeometryPoint",
      returnGeometry: "false",
      returnCatalogItems: "false",
      f: "json",
    });
    const { x, y, spatialReference } = JSON.parse(geometry ?? "");
    expect([x / PIXEL, y / PIXEL].map(Math.round)).toEqual([-50, 10]);
    expect(spatialReference).toEqual({ wkid: 3857 });
    const size = JSON.parse(pixelSize ?? "");
    expect(size).toEqual({
      x: expect.closeTo(PIXEL, 2),
      y: expect.closeTo(PIXEL, 2),
      spatialReference: { wkid: 3857 },
    });
    expect(hits).toEqual([{ value: 2294.1, values: [2294.1], source: pixel("2294.1") }]);
    expect(log).toEqual([]);
  });

  it.each([
    ["589, 760, 641", 589, [589, 760, 641]],
    ["1 2 3", 1, [1, 2, 3]],
    ["0", 0, [0]],
    ["-3.5e-2", -0.035, [-0.035]],
    ["NoData, 7", Number.NaN, [Number.NaN, 7]],
  ])("reads the bands of %s", async (text, value, values) => {
    answers["identify"] = () => pixel(text);
    const { layer, click } = await setup();
    const hits = hitsOf(layer);
    await click();
    expect(hits).toEqual([{ value, values, source: pixel(text) }]);
  });

  it.each(["NoData", "NoData, NoData", ""])("lets the click go on for %j", async (text) => {
    answers["identify"] = () => pixel(text);
    const { layer, click, errors } = await setup();
    const hits = hitsOf(layer);
    await click();
    expect(asked("identify")).toHaveLength(1);
    expect(hits).toEqual([]);
    expect(log).toEqual(["map"]);
    expect(errors).toEqual([]);
  });

  it("can ask for the value of a function", async () => {
    const { layer, click } = await setup(
      `raster-function="Slope Map" query-raster-function="Slope Degrees"`,
    );
    const { leaflet } = layer;
    hitsOf(layer);
    await click();
    expect(ruleOf("identify")).toEqual({ rasterFunction: "Slope Degrees" });
    layer.queryRasterFunction = `{"rasterFunction":"Aspect"}`;
    await click();
    expect(ruleOf("identify")).toEqual({ rasterFunction: "Aspect" });
    expect(layer.leaflet).toBe(leaflet);
    expect(asked("exportImage")).toHaveLength(1);
  });

  it("asks about the zoom of the tile", async () => {
    answers["ImageServer"] = () => ({ ...CACHED, maxScale: 591657527.591555 / 2 ** 2 });
    const { layer, click } = await setup();
    hitsOf(layer);
    await click();
    expect(JSON.parse(last("identify")["pixelSize"] ?? "").x / PIXEL).toBeCloseTo(2, 3);
  });

  it("does not ask a service that cannot answer, nor where nothing is shown", async () => {
    answers["ImageServer"] = () => ({ ...CACHED, capabilities: "TilesOnly,Tilemap" });
    const closed = await setup();
    hitsOf(closed.layer);
    await closed.click();
    answers["ImageServer"] = () => DYNAMIC;
    const far = await setup(`max-zoom="2"`);
    hitsOf(far.layer);
    await far.click();
    expect(asked("identify")).toEqual([]);
    expect(log).toEqual(["map", "map"]);
  });

  it("opens its popup, and can be asked without a click", async () => {
    answers["identify"] = () => pixel("12");
    const { layer, click } = await setup("", { inside: "<leaflet-popup>Here</leaflet-popup>" });
    await click();
    expect(query(layer, "leaflet-popup", PopupElement).open).toBe(true);
    const { signal } = new AbortController();
    expect((await layer.valueAt([0, 0], { signal }))?.value).toBe(12);
    expect(asked("identify").at(-1)?.signal).toBe(signal);
    answers["identify"] = () => pixel("NoData");
    expect(await layer.valueAt([0, 0])).toBeUndefined();
    layer.remove();
    expect(await layer.valueAt([0, 0])).toBeUndefined();
  });
});

describe("the errors of an ArcGIS image layer", () => {
  const error = {
    code: 400,
    message: "Invalid parameters.",
    details: ["Invalid parameters.", "Raster band not found.", ""],
  };

  it("reads them also when the server says that they are an image", async () => {
    answers["exportImage"] = () =>
      new Response(JSON.stringify({ error }), { headers: { "content-type": "image/png" } });
    const { errors } = await setup();
    expect(errors).toEqual([
      "Error: The ArcGIS server has an error: Invalid parameters. Raster band not found. (400)",
    ]);
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("says what there is instead of an image", async () => {
    answers["exportImage"] = () =>
      new Response("<html></html>", { headers: { "content-type": "text/html" } });
    const { errors } = await setup();
    expect(errors).toEqual([expect.stringContaining("text/html")]);
  });
});

describe("the types of ArcGISImageLayerElement", () => {
  it("has the value of a pixel as the hit", () => {
    new ArcGISImageLayerElement().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<PixelValue>();
      expectTypeOf(hit.value).toBeNumber();
      expectTypeOf(hit.values).toEqualTypeOf<readonly number[]>();
    });
  });
});
