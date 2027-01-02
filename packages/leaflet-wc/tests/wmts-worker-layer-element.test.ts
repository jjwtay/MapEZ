// @vitest-environment jsdom
import type { OutdatedArea } from "@map-worker/core";
import type { GetFeatureInfoOptions, GetTileOptions, WmtsClient } from "@map-worker/wmts";
import { type TileGrid as Grid, webMercatorQuad } from "@wmts-ts/grid";
import { type CRS, EPSG3857, EPSG4326, EPSG900913, type GridLayer, TileLayer } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  GridLayerElement,
  type LayerFeature,
  MapElement,
  type TileGrid,
  type WMTSWorkerLayerClient,
  WMTSWorkerLayerElement,
  WorkerLayerElement,
} from "../src/index.js";
import type { LeafletElements } from "../src/react.js";
import { leafletOf, mount, query, settle } from "./helpers.js";

/** A grid of 512 pixels, whose first level is the world at zoom 1. */
const LARGE: TileGrid = {
  id: "Large",
  crs: "EPSG:3857",
  levels: [0, 1, 2].map((level) => ({
    id: `L${level}`,
    resolution: 156543.03392804097 / 2 ** (level + 1),
    corner: [-20037508.342789244, 20037508.342789244],
    tileSize: [512, 512],
    size: [2 ** level, 2 ** level],
  })),
};

const image = { close: vi.fn<() => void>() };
const shown = vi.fn<(image: unknown) => void>();
const getTile = vi.fn<(options: GetTileOptions) => Promise<unknown>>();
const getFeatureInfo = vi.fn<(options: GetFeatureInfoOptions) => Promise<unknown>>();
const listeners = new Map<string, Set<(event: never) => void>>();
// The images are stand-ins, since jsdom has no ImageBitmap.
const client = {
  getTile,
  getFeatureInfo,
  on(type: string, listener: (event: never) => void) {
    listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
    return () => void listeners.get(type)?.delete(listener);
  },
} as unknown as WMTSWorkerLayerClient;

const outdated = (area: OutdatedArea): void => {
  for (const listener of listeners.get("outdated") ?? []) listener(area as never);
};

/** What was asked for, and forgets it. */
const asked = (): readonly GetTileOptions[] => getTile.mock.calls.splice(0).flat();

beforeEach(() => {
  listeners.clear();
  getTile.mockReset().mockResolvedValue(image);
  image.close.mockReset();
  getFeatureInfo.mockReset().mockResolvedValue([]);
  shown.mockReset();
  // jsdom gives a map no size, and has no canvas.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    transferFromImageBitmap: shown,
  } as never);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A map of 200 x 100 pixels around 0, 0. */
async function setup(attributes = "", { zoom = 3, crs = EPSG3857 as typeof CRS } = {}) {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="${zoom}" fade-animation="false"></leaflet-map>`,
  );
  const mapElement = query(root, "leaflet-map", MapElement);
  mapElement.crs = crs;
  await settle();
  const map = leafletOf(mapElement);
  mapElement.innerHTML = `<leaflet-wmts-worker-layer layers="reports" ${attributes}></leaflet-wmts-worker-layer>`;
  const element = query(root, "leaflet-wmts-worker-layer", WMTSWorkerLayerElement);
  const errors: string[] = [];
  vi.spyOn(console, "error").mockImplementation((error) => errors.push(String(error)));
  element.client = client;
  await settle();
  const log: unknown[] = [];
  map.on("click", () => log.push("map"));
  return {
    map,
    element,
    errors,
    log,
    async click() {
      const at = { bubbles: true, cancelable: true, detail: 1, clientX: 50, clientY: 40 };
      map.getContainer().dispatchEvent(new MouseEvent("click", at));
      await settle();
      await settle();
    },
  };
}

describe("<leaflet-wmts-worker-layer>", () => {
  it("has types of its own for the client, to which that of map-worker fits", () => {
    expectTypeOf<WmtsClient>().toExtend<WMTSWorkerLayerClient>();
    type Asked<K extends "getTile" | "getFeatureInfo"> = Parameters<
      Required<WMTSWorkerLayerClient>[K]
    >[0];
    expectTypeOf<Asked<"getTile">>().toExtend<GetTileOptions>();
    expectTypeOf<Asked<"getFeatureInfo">>().toExtend<GetFeatureInfoOptions>();
    // A client of your own needs no more than what the layer uses.
    expectTypeOf<{
      getTile: () => Promise<ImageBitmap>;
      on: () => () => void;
    }>().toExtend<WMTSWorkerLayerClient>();
    expectTypeOf<{ on: () => () => void }>().not.toExtend<WMTSWorkerLayerClient>();
  });

  it("is a layer of a worker, which needs a client and layers", async () => {
    const { element } = await setup();
    expect(WMTSWorkerLayerElement.elementName).toBe("leaflet-wmts-worker-layer");
    expect(element).toBeInstanceOf(WorkerLayerElement);
    expect(element).toBeInstanceOf(GridLayerElement);
    expectTypeOf(element.leaflet).toExtend<GridLayer | undefined>();
    expectTypeOf<Grid>().toExtend<TileGrid>();
    type Props = LeafletElements["leaflet-wmts-worker-layer"];
    expectTypeOf<Props["grid"]>().toEqualTypeOf<string | TileGrid | undefined>();
    expectTypeOf<Props>().not.toHaveProperty("featuresAt");
    element.layers = undefined;
    await settle();
    expect(element.leaflet).toBeUndefined();
    element.layers = "reports";
    expect(element.leaflet).toBeDefined();
    element.client = undefined;
    await settle();
    expect(element.leaflet).toBeUndefined();
  });

  it("asks for the tiles by their zoom, and shows them", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { errors } = await setup(`styles="night"`);
    const common = {
      layers: ["reports"],
      styles: ["night"],
      pixelRatio: 2,
      z: 3,
      signal: expect.any(AbortSignal),
    };
    expect(asked()).toEqual([
      { ...common, x: 3, y: 3 },
      { ...common, x: 4, y: 3 },
      { ...common, x: 3, y: 4 },
      { ...common, x: 4, y: 4 },
    ]);
    expect(shown).toHaveBeenCalledTimes(4);
    expect(errors).toEqual([]);
  });

  it("asks for a grid by its name", async () => {
    const { element } = await setup(`grid="WebMercatorQuad"`);
    expect(asked()[0]).toMatchObject({ grid: "WebMercatorQuad", z: 3, x: 3, y: 3 });
    element.grid = "Other";
    await settle();
    expect(asked()[0]).toMatchObject({ grid: "Other" });
  });

  it.each([EPSG3857, EPSG900913])(
    "counts zooms in web mercator as the worker does, for larger tiles too",
    async (crs) => {
      await setup(`tile-size="512"`, { crs });
      expect(asked()[0]).toMatchObject({ z: 2, x: 1, y: 1 });
    },
  );

  it("takes the position of the level as the zoom in other systems", async () => {
    await setup(`tile-size="512"`, { crs: EPSG4326 });
    expect(asked()[0]).toMatchObject({ z: 3 });
  });

  it("asks for the levels that fit to the map, when it has the grid", async () => {
    const { element, map, errors } = await setup("", { zoom: 2 });
    asked();
    element.grid = LARGE;
    await settle();
    expect(asked().map(({ level, column, row, grid }) => [grid, level, column, row])).toEqual([
      ["Large", "L1", 0, 0],
      ["Large", "L1", 1, 0],
      ["Large", "L1", 0, 1],
      ["Large", "L1", 1, 1],
    ]);
    expect(leafletOf(element).getTileSize().x).toBe(512);
    map.setZoom(5, { animate: false });
    await settle();
    expect(asked()[0]).toMatchObject({ level: "L2" });
    map.setZoom(0, { animate: false });
    await settle();
    expect(asked()).toEqual([]);
    expect(errors).toEqual([]);
    // The zooms of the map are not limited by it, only by other layers.
    new TileLayer("https://other.example", { minZoom: 2, maxZoom: 9 }).addTo(map);
    expect([map.getMinZoom(), map.getMaxZoom()]).toEqual([2, 9]);
  });

  it("can be at fewer zooms than the grid", async () => {
    const { element, map } = await setup(`min-zoom="2" max-native-zoom="2"`);
    asked();
    element.grid = LARGE;
    await settle();
    expect(asked()[0]).toMatchObject({ level: "L1" });
    map.setZoom(1, { animate: false });
    await settle();
    expect(asked()).toEqual([]);
  });

  it("does not ask for tiles that the grid does not have", async () => {
    const levels = webMercatorQuad.levels.map((level) => ({ ...level, size: [4, 4] as const }));
    const { element } = await setup();
    asked();
    const loaded = vi.fn<() => void>();
    element.addEventListener("leaflet-ready", () => leafletOf(element).on("load", loaded));
    element.grid = { ...webMercatorQuad, levels };
    await settle();
    await settle();
    expect(asked().map(({ column, row }) => [column, row])).toEqual([[3, 3]]);
    expect(loaded).toHaveBeenCalledOnce();
  });

  it("says why when the grid does not fit to the map", async () => {
    const { element, errors } = await setup();
    asked();
    element.grid = { ...LARGE, crs: "EPSG:28992" };
    await settle();
    expect(errors).toEqual([
      'Error: The layer "reports" has no tiles for a map in EPSG:3857, only in EPSG:28992 (Large)',
    ]);
    expect(asked()).toEqual([]);
  });

  it("closes images that come after it is removed", async () => {
    const { element } = await setup();
    const answers: ((value: unknown) => void)[] = [];
    getTile.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    outdated({ layer: "reports" });
    element.remove();
    for (const answer of answers) answer(image);
    await settle();
    expect(answers).toHaveLength(4);
    expect(image.close).toHaveBeenCalledTimes(4);
  });

  it("draws outdated tiles again, and stops listening when it is removed", async () => {
    const { element, map } = await setup();
    asked();
    outdated({ layer: "reports", crs: "EPSG:3857", bbox: [-20, 10, -10, 20] });
    await settle();
    expect(asked()).toMatchObject([{ z: 3, x: 3, y: 3 }]);
    for (const listener of listeners.get("capabilities") ?? []) listener({} as never);
    await settle();
    expect(asked()).toHaveLength(4);
    element.layers = "a,b";
    await settle();
    expect(asked()[0]).toMatchObject({ layers: ["a", "b"] });
    // Tiles that are gone are not drawn again.
    leafletOf(element).redraw();
    await settle();
    map.setZoom(5, { animate: false });
    await settle();
    asked();
    outdated({ layer: "a" });
    await settle();
    expect(asked().every(({ z }) => z === 5)).toBe(true);
    element.remove();
    expect([...listeners.values()].map(({ size }) => size)).toEqual([0, 0]);
  });

  it("tells about tiles that fail", async () => {
    const { element } = await setup();
    const failed = vi.fn<(event: unknown) => void>();
    leafletOf(element).on("tileerror", failed);
    const error = new Error("no");
    getTile.mockRejectedValue(error);
    outdated({ layer: "reports" });
    await settle();
    expect(failed).toHaveBeenCalledTimes(4);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ error }));
    // Leaflet does not wait for those that have never worked.
    const loaded = vi.fn<() => void>();
    leafletOf(element).on("load", loaded);
    leafletOf(element).redraw();
    await settle();
    expect(loaded).toHaveBeenCalledOnce();
  });

  it("asks the worker about the tile that is clicked, and has the features as the hit", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { element, click, log } = await setup(`styles="night" grid="WebMercatorQuad"`);
    element.addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<readonly LayerFeature[]>();
      log.push(hit);
    });
    getFeatureInfo.mockResolvedValue([{ layer: "reports", content: { wind: 12 } }]);
    await click();
    expect(log).toEqual([[{ layer: "reports", properties: { wind: 12 }, source: { wind: 12 } }]]);
    expect(getFeatureInfo).toHaveBeenCalledExactlyOnceWith({
      layers: ["reports"],
      styles: ["night"],
      grid: "WebMercatorQuad",
      z: 3,
      x: 3,
      y: 3,
      pixelRatio: 2,
      // In pixels of the grid. It is the middle of one of the image, which has two for each.
      i: 206.25,
      j: 246.25,
      infoFormat: "application/geo+json",
      featureCount: 10,
      signal: expect.any(AbortSignal),
    });
    element.setAttribute("info-format", "text/html");
    element.setAttribute("query-layers", "x,y");
    element.setAttribute("feature-count", "2");
    getFeatureInfo.mockResolvedValue([]);
    await click();
    expect(getFeatureInfo.mock.lastCall?.[0]).toMatchObject({
      infoFormat: "text/html",
      queryLayers: ["x", "y"],
      featureCount: 2,
    });
    expect(log.at(-1)).toBe("map");
  });

  it("leaves clicks to others where it has no tile, or a client that cannot answer", async () => {
    const levels = webMercatorQuad.levels.map((level) => ({ ...level, size: [1, 1] as const }));
    const { element, click, log } = await setup();
    element.addEventListener("click", ({ hit }) => log.push(hit));
    element.grid = { ...webMercatorQuad, levels };
    await settle();
    await click();
    expect(getFeatureInfo).not.toHaveBeenCalled();
    expect(await element.featuresAt([0, 0])).toEqual([]);
    element.grid = undefined;
    element.client = { getTile: client.getTile, on: client.on };
    await settle();
    await click();
    expect(log).toEqual(["map", "map"]);
  });
});
