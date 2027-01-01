// @vitest-environment jsdom
import { type LayerFeature, type MapPoint, mapGrid, WEB_MERCATOR } from "@mapez/client-core";
import { describe, expect, expectTypeOf, it } from "vitest";
import { ArcGISMap, type ArcGISMapOptions, loadService, wkidOf } from "../src/index.js";
import { answers, asked, last, MAP, TILE_INFO, useServer } from "./server.js";

const layer = (id: number, name: string, more: object = {}): object => ({
  id,
  name,
  subLayerIds: null,
  minScale: 0,
  maxScale: 0,
  ...more,
});

const DESCRIPTION = {
  capabilities: "Map,Query",
  maxImageWidth: 1000,
  maxImageHeight: 1000,
  singleFusedMapCache: true,
  tileInfo: TILE_INFO,
  layers: [
    layer(0, "Signs", { minScale: 50000 }),
    layer(1, "Traffic", { subLayerIds: [2, 3, 4] }),
    layer(2, "Jams, today"),
    layer(3, "Works", { maxScale: 1000000 }),
    layer(4, "Plans"),
  ],
};

const results = [
  { layerId: 2, layerName: "Jams", attributes: { objectid: 7, km: 3 }, geometry: { x: 1 } },
  { layerId: 2, layerName: "Jams", attributes: { km: 4 } },
  { layerId: 4, layerName: "Plans", attributes: { FID: "a1" } },
];

useServer({ MapServer: () => DESCRIPTION, identify: () => ({ results }) });

const mapOf = async (options: ArcGISMapOptions = {}): Promise<ArcGISMap> =>
  new ArcGISMap(await loadService(MAP), options);

const IMAGE = { crs: "EPSG:3857", box: [0, 10, 20, 30], width: 400, height: 200 } as const;
const PLACE: MapPoint = { crs: "EPSG:3857", point: [1000, 2000], resolution: 10 };

const parametersOf = (url: string): Record<string, string> =>
  Object.fromEntries(new URL(url).searchParams);

describe("ArcGISMap", () => {
  it("is shown by the tiles of the service if they have what is asked for", async () => {
    expect((await mapOf()).shownBy).toBe("tiles");
    expect((await mapOf({ layers: ["Signs"] })).shownBy).toBe("image");
    expect((await mapOf({ params: { time: 1 } })).shownBy).toBe("image");
    expect((await mapOf({ layers: [] })).shownBy).toBe("nothing");
  });

  it("finds the tiles that fit to a map", async () => {
    const map = await mapOf();
    const tiles = map.tilesFor(WEB_MERCATOR);
    expect(tiles).toMatchObject({ minZoom: 0, maxZoom: 5, tileSize: [256, 256] });
    const tile = tiles?.tileOf({ x: 4, y: 2, z: 3 });
    expect(tile && map.tileUrl(tile)).toBe(`${MAP}/tile/3/2/4`);
    const other = mapGrid({ crs: "EPSG:28992", corner: [0, 0], resolution: 1000 });
    expect(map.tilesFor(other)).toBeUndefined();
    expect((await mapOf({ layers: [0] })).tilesFor(WEB_MERCATOR)).toBeUndefined();
  });

  it("has the address of an image of a part of a map", async () => {
    const url = (await mapOf()).imageUrl(IMAGE);
    expect(url).toMatch(`${MAP}/export?`);
    expect(parametersOf(url)).toEqual({
      bbox: "0,10,20,30",
      bboxSR: "3857",
      imageSR: "3857",
      size: "400,200",
      dpi: "96",
      format: "png32",
      transparent: "true",
      f: "image",
    });
  });

  it("has options for it", async () => {
    const map = await mapOf({
      layers: ["Jams, today", 0, "4"],
      format: "jpg",
      transparent: false,
      params: { time: "1,2", dpi: 120 },
    });
    expect(parametersOf(map.imageUrl(IMAGE))).toMatchObject({
      layers: "show:2,0,4",
      format: "jpg",
      transparent: "false",
      time: "1,2",
      dpi: "120",
    });
  });

  it("has as many pixels as the screen, and as the server can give", async () => {
    const map = await mapOf();
    expect(parametersOf(map.imageUrl(IMAGE, 2))).toMatchObject({ size: "800,400", dpi: "192" });
    expect(parametersOf(map.imageUrl(IMAGE, 5))).toMatchObject({ size: "1000,500", dpi: "240" });
    const thin = { ...IMAGE, height: 0.1 };
    expect(parametersOf(map.imageUrl(thin))).toMatchObject({ size: "400,1" });
  });

  it("needs a system with an EPSG code", async () => {
    const map = await mapOf();
    expect(() => map.imageUrl({ ...IMAGE, crs: "Simple" })).toThrow("EPSG code");
    expect(() => map.imageUrl({ ...IMAGE, crs: "" })).toThrow("EPSG code");
  });

  it("has the number of a system", () => {
    expect(wkidOf("EPSG:28992")).toBe(28992);
    expect(() => wkidOf("CRS:84")).toThrow("EPSG code");
  });

  it("says that the service does not have a layer", async () => {
    await expect(mapOf({ layers: ["Nope"] })).rejects.toThrow('has no layer "Nope"');
  });
});

describe("featuresAt of an ArcGISMap", () => {
  it("asks what is at a place", async () => {
    const map = await mapOf({ params: { time: 1 } });
    const { signal } = new AbortController();
    const features = await map.featuresAt(PLACE, { signal });
    expectTypeOf(features).toEqualTypeOf<readonly LayerFeature[] | undefined>();
    expect(features).toEqual([
      { layer: "Jams", id: 7, properties: { objectid: 7, km: 3 }, source: results[0] },
      { layer: "Jams", properties: { km: 4 }, source: results[1] },
      { layer: "Plans", id: "a1", properties: { FID: "a1" }, source: results[2] },
    ]);
    expect(last("identify")).toEqual({
      geometry: "1000,2000",
      geometryType: "esriGeometryPoint",
      sr: "3857",
      mapExtent: "495,1495,1505,2505",
      imageDisplay: "101,101,96",
      tolerance: "3",
      layers: "visible",
      returnGeometry: "true",
      maxAllowableOffset: "10",
      returnFieldName: "true",
      returnUnformattedValues: "true",
      f: "json",
      time: "1",
    });
    expect(asked("identify")[0]?.init).toEqual({ signal });
  });

  it("asks the layers that are shown at the scale", async () => {
    const map = await mapOf({ layers: ["Signs", "Traffic"] });
    const layersAt = async (place: Partial<MapPoint>): Promise<string | undefined> => {
      await map.featuresAt({ ...PLACE, ...place });
      return last("identify")["layers"];
    };
    // Signs are for a closer look, and Works for one from afar.
    expect(await layersAt({ resolution: 1000 })).toBe("all:2,3,4");
    expect(await layersAt({ resolution: 100 })).toBe("all:2,4");
    expect(await layersAt({ resolution: 10 })).toBe("all:0,2,4");
    // A pixel of a degree has more than 100 km.
    expect(await layersAt({ crs: "EPSG:4326", resolution: 1 })).toBe("all:2,3,4");
    expect(await layersAt({ crs: "EPSG:4258", resolution: 1, metersPerUnit: 111_319 })).toBe(
      "all:2,3,4",
    );
  });

  it("knows at once when nothing is shown or the service cannot say", async () => {
    const signs = await mapOf({ layers: ["Signs"] });
    expect(signs.featuresAt({ ...PLACE, resolution: 1000 })).toBeUndefined();
    answers["MapServer"] = () => ({ ...DESCRIPTION, capabilities: "Map" });
    expect((await mapOf()).featuresAt(PLACE)).toBeUndefined();
    expect(asked("identify")).toEqual([]);
  });

  it("can ask the topmost only, or others, and how close", async () => {
    const map = await mapOf({ layers: ["Traffic"] });
    const top = await map.featuresAt(PLACE, { queryLayers: "top", tolerance: 9 });
    expect(top?.map(({ layer: name }) => name)).toEqual(["Jams", "Jams"]);
    expect(last("identify")).toMatchObject({ layers: "all:2,4", tolerance: "9" });
    await map.featuresAt(PLACE, { queryLayers: ["Works", 0] });
    expect(last("identify")["layers"]).toBe("all:3,0");
    expect(map.featuresAt(PLACE, { queryLayers: [] })).toBeUndefined();
    expect(() => map.featuresAt(PLACE, { queryLayers: ["Nope"] })).toThrow('has no layer "Nope"');
  });

  it("has nothing for an answer without results", async () => {
    answers["identify"] = () => ({});
    expect(await (await mapOf()).featuresAt(PLACE)).toEqual([]);
  });
});
