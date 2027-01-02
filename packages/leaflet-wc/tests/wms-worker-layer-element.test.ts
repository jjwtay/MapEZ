// @vitest-environment jsdom
import { type GridLayer, GridLayer as LeafletGridLayer } from "leaflet";
import type { OutdatedArea } from "@map-worker/core";
import type { GetFeatureInfoOptions, GetMapOptions, WmsClient } from "@map-worker/wms";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  GridLayerElement,
  type LayerFeature,
  type MapElement,
  type WMSWorkerLayerClient,
  WMSWorkerLayerElement,
  type WMSWorkerPointMap,
} from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

/** Half the width of the world in web mercator, in meters. */
const HALF = 20037508.342789244;

interface Call {
  readonly options: GetMapOptions;
  readonly image: { readonly close: () => void };
  readonly answer: () => void;
  readonly fail: (error: Error) => void;
}

/** A client whose maps are answered by the test. */
function fakeClient() {
  const calls: Call[] = [];
  const listeners = new Map<string, Set<(event: never) => void>>();
  const fake = {
    getMap: (options: GetMapOptions) =>
      new Promise((resolve, reject) => {
        const image = { close: () => {} };
        options.signal?.addEventListener("abort", () => reject(options.signal?.reason));
        calls.push({ options, image, answer: () => resolve({ image, failed: [] }), fail: reject });
      }),
    on(type: string, listener: (event: never) => void) {
      const all = listeners.get(type) ?? new Set();
      listeners.set(type, all.add(listener));
      return () => void all.delete(listener);
    },
  };
  return {
    // The images are stand-ins, since jsdom has no ImageBitmap.
    client: fake as unknown as WMSWorkerLayerClient,
    calls,
    /** Answers what is asked, and forgets it. */
    async answerAll() {
      for (const call of calls.splice(0)) call.answer();
      await settle();
    },
    outdated(area: OutdatedArea) {
      for (const listener of listeners.get("outdated") ?? []) listener(area as never);
    },
    capabilities() {
      for (const listener of listeners.get("capabilities") ?? []) listener({} as never);
    },
    listening: () => [...listeners.values()].reduce((sum, { size }) => sum + size, 0),
  };
}

const shown = vi.fn<(image: unknown) => void>();

beforeEach(() => {
  // jsdom cannot fade tiles in.
  Object.assign(HTMLElement.prototype, { animate: () => ({}) });
  // jsdom gives a map no size, and has no canvas.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(256);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(256);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    transferFromImageBitmap: shown,
  } as unknown as null);
});

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  shown.mockReset();
});

function setup(attributes = `layers="reports"`) {
  const fake = fakeClient();
  const { root, map } = inPane(
    `<leaflet-wms-worker-layer ${attributes}></leaflet-wms-worker-layer>`,
  );
  const element = query(root, "leaflet-wms-worker-layer", WMSWorkerLayerElement);
  element.client = fake.client;
  return { ...fake, map, element };
}

/** The requests for the tile whose north-west corner is 0, 0. */
const middle = (calls: readonly Call[]) =>
  calls.filter(({ options: { bbox } }) => Math.abs(bbox[0]) < 1 && Math.abs(bbox[3]) < 1);

/** Clicks 10 and 30 pixels from the middle of the map. */
const click = async (map: MapElement) => {
  const at = { bubbles: true, cancelable: true, detail: 1, clientX: 118, clientY: 98 };
  map.leaflet?.getContainer().dispatchEvent(new MouseEvent("click", at));
  await settle();
};

/** A layer with a listener for clicks, and a client that can say what is there. */
async function setupInfo(attributes?: string) {
  const info = vi.fn<(options: GetFeatureInfoOptions) => Promise<unknown>>();
  info.mockResolvedValue({ answers: [], failed: [] });
  const { client, element, map, ...rest } = setup(attributes);
  element.client = Object.assign(client, { getFeatureInfo: info });
  // The layer is replaced for the new client.
  await settle();
  const hits: (readonly LayerFeature[])[] = [];
  element.addEventListener("click", ({ hit }) => hits.push(hit));
  const onMap = vi.fn<() => void>();
  map.leaflet?.on("click", onMap);
  return { ...rest, client, element, map, info, hits, onMap };
}

describe("WMSWorkerLayerElement", () => {
  it("is a grid layer element, which needs a client and layers", async () => {
    const { element, client } = setup("");
    expect(element).toBeInstanceOf(GridLayerElement);
    expectTypeOf(element.leaflet).toExtend<GridLayer | undefined>();
    expect(element.leaflet).toBeUndefined();
    element.layers = "reports";
    expect(element.leaflet).toBeInstanceOf(LeafletGridLayer);
    expect(element.client).toBe(client);
    element.client = undefined;
    await settle();
    expect(element.leaflet).toBeUndefined();
  });

  it("has types of its own for the client, to which that of map-worker fits", () => {
    expectTypeOf<WmsClient>().toExtend<WMSWorkerLayerClient>();
    type Asked<K extends "getMap" | "getFeatureInfo"> = Parameters<
      Required<WMSWorkerLayerClient>[K]
    >[0];
    expectTypeOf<Asked<"getMap">>().toExtend<GetMapOptions>();
    expectTypeOf<Asked<"getFeatureInfo">>().toExtend<GetFeatureInfoOptions>();
    type Question = WMSWorkerPointMap & { readonly infoFormat: string };
    expectTypeOf<Question>().toExtend<GetFeatureInfoOptions>();
    expectTypeOf<Question>().toExtend<Asked<"getFeatureInfo">>();
    // A client of your own needs no more than what the layer uses.
    expectTypeOf<{
      getMap: () => Promise<{ image: ImageBitmap }>;
      on: () => () => void;
    }>().toExtend<WMSWorkerLayerClient>();
    expectTypeOf<{ on: () => () => void }>().not.toExtend<WMSWorkerLayerClient>();
  });

  it("asks the client for each tile, by its box in the CRS of the map", () => {
    const { calls } = setup(`layers="a,b" styles="x,"`);
    const [call] = middle(calls);
    expect(call?.options).toMatchObject({
      layers: ["a", "b"],
      styles: ["x", ""],
      crs: "EPSG:3857",
      width: 256,
      height: 256,
      pixelRatio: 1,
    });
    [0, -HALF / 2, HALF / 2, 0].forEach((side, index) =>
      expect(call?.options.bbox[index]).toBeCloseTo(side, 3),
    );
  });

  it("asks for as many pixels as a dense screen has", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { calls } = setup();
    expect(calls[0]?.options).toMatchObject({ width: 512, height: 512, pixelRatio: 2 });
  });

  it("shows the images on the tiles", async () => {
    const { calls, answerAll, element } = setup();
    const images = calls.map(({ image }) => image);
    const loaded = vi.fn<() => void>();
    leafletOf(element).on("tileload", loaded);
    await answerAll();
    expect(shown.mock.calls.flat()).toEqual(images);
    expect(loaded).toHaveBeenCalledTimes(images.length);
  });

  it("asks again for just the tiles of an outdated area, and keeps their elements", async () => {
    const { calls, answerAll, outdated, element } = setup();
    await answerAll();
    const tiles = [...(leafletOf(element).getContainer()?.querySelectorAll("canvas") ?? [])];
    outdated({ layer: "reports", crs: "EPSG:3857", bbox: [1000, -2000, 2000, -1000] });
    expect(calls).toHaveLength(1);
    expect(middle(calls)).toHaveLength(1);
    await answerAll();
    expect([...(leafletOf(element).getContainer()?.querySelectorAll("canvas") ?? [])]).toEqual(
      tiles,
    );
  });

  it("asks again for all tiles when an area has no box, or one in another CRS", async () => {
    const { calls, answerAll, outdated } = setup();
    const all = calls.length;
    await answerAll();
    outdated({ layer: "reports" });
    expect(calls).toHaveLength(all);
    await answerAll();
    outdated({ layer: "reports", crs: "CRS:84", bbox: [170, 80, 171, 81] });
    expect(calls).toHaveLength(all);
  });

  it("asks again for just the tiles in the areas of its CRS, when there are several", async () => {
    const { calls, answerAll, outdated } = setup();
    const all = calls.length;
    await answerAll();
    const other = { crs: "CRS:84", bbox: [-180, -90, 180, 90] } as const;
    outdated({
      layer: "reports",
      areas: [other, { crs: "EPSG:3857", bbox: [1000, -2000, 2000, -1000] }],
    });
    expect(calls).toHaveLength(1);
    expect(middle(calls)).toHaveLength(1);
    await answerAll();
    outdated({
      layer: "reports",
      areas: [
        { crs: "EPSG:3857", bbox: [1000, -2000, 2000, -1000] },
        { crs: "EPSG:3857", bbox: [-2000, 1000, -1000, 2000] },
      ],
    });
    expect(calls).toHaveLength(2);
    await answerAll();
    outdated({ layer: "reports", areas: [other] });
    expect(calls).toHaveLength(all);
  });

  it("asks once more after the answer, however often a tile gets outdated until then", async () => {
    const { calls, outdated } = setup();
    const all = calls.length;
    outdated({ layer: "reports" });
    outdated({ layer: "reports" });
    expect(calls).toHaveLength(all);
    calls[0]?.answer();
    await settle();
    expect(calls).toHaveLength(all + 1);
    calls[all]?.answer();
    await settle();
    expect(calls).toHaveLength(all + 1);
  });

  it("asks again when the layers of the client change", async () => {
    const { calls, answerAll, capabilities } = setup();
    const all = calls.length;
    await answerAll();
    capabilities();
    expect(calls).toHaveLength(all);
  });

  it("updates layers and styles in place", async () => {
    const { calls, answerAll, element } = setup();
    const before = element.leaflet;
    await answerAll();
    element.layers = "other";
    expect(element.leaflet).toBe(before);
    expect(calls[0]?.options.layers).toEqual(["other"]);
  });

  it("reports a tile that fails, and shows it when it works later", async () => {
    const { calls, answerAll, outdated, element } = setup();
    const failed = vi.fn<(event: unknown) => void>();
    const loaded = vi.fn<() => void>();
    leafletOf(element).on("tileerror", failed);
    leafletOf(element).on("tileload", loaded);
    const error = new Error("no");
    calls[0]?.fail(error);
    await settle();
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ error }));
    calls.splice(0);
    outdated({ layer: "reports" });
    await answerAll();
    expect(loaded).toHaveBeenCalled();
  });

  it("aborts what is pending and stops listening when it is removed", async () => {
    const { calls, listening, element } = setup();
    expect(listening()).toBe(2);
    element.remove();
    await settle();
    expect(calls.every(({ options }) => options.signal?.aborted)).toBe(true);
    expect(listening()).toBe(0);
  });

  it("gives the map around a point, to ask what is there", () => {
    const { element } = setup();
    const at = element.mapAt([0, 360]);
    expect(at).toMatchObject({ layers: ["reports"], crs: "EPSG:3857", pixelRatio: 1 });
    if (!at) throw new Error("Expected a map");
    const [west, south, east, north] = at.bbox;
    // The middle of the pixel is the point, which is in the first copy of the world.
    expect(west + ((at.i + 0.5) / at.width) * (east - west)).toBeCloseTo(0, 3);
    expect(north - ((at.j + 0.5) / at.height) * (north - south)).toBeCloseTo(0, 3);
    // At zoom 2, the world is 1024 pixels wide.
    expect((east - west) / at.width).toBeCloseTo((2 * HALF) / 1024, 3);
    element.remove();
    expect(element.mapAt([0, 0])).toBeUndefined();
  });

  describe("with a listener for clicks", () => {
    it("asks the worker about the tile that is shown", async () => {
      vi.stubGlobal("devicePixelRatio", 2);
      const { map, info, calls, onMap } = await setupInfo(`layers="a,b" styles="x,y"`);
      await click(map);
      const tile = calls.find(
        ({ options: { bbox } }) => Math.abs(bbox[2]) < 1 && Math.abs(bbox[1]) < 1,
      );
      const { signal: _, ...view } = tile?.options ?? {};
      const [options] = info.mock.lastCall ?? [];
      expect(options).toEqual({
        ...view,
        // 10 and 30 pixels from the south-east corner of the tile, which has 2 pixels for each.
        i: 492,
        j: 452,
        infoFormat: "application/geo+json",
        featureCount: 10,
        signal: expect.any(AbortSignal),
      });
      expect(onMap).toHaveBeenCalledOnce();
    });

    it("has the same features as other WMS layers", async () => {
      const { element, map, info, hits, onMap } = await setupInfo();
      const { leaflet } = element;
      element.setAttribute("info-format", "application/json");
      element.setAttribute("query-layers", "a,b");
      element.setAttribute("feature-count", "2");
      await settle();
      expect(element.leaflet).toBe(leaflet);
      const one = { type: "Feature", id: 1, properties: { name: "one" }, geometry: null };
      const two = { type: "Feature", properties: null, geometry: null };
      const answers = [
        { layer: "a", content: { type: "FeatureCollection", features: [one, two] } },
        { layer: "b", content: one },
        { layer: "c", content: [two] },
        { layer: "d", content: { wind: 12 } },
        { layer: "e", content: "<b>Text</b>" },
        { layer: "f", content: { type: "FeatureCollection", features: [] } },
      ];
      info.mockResolvedValue({ answers, failed: [] });
      await click(map);
      expect(info.mock.lastCall?.[0]).toMatchObject({
        infoFormat: "application/json",
        queryLayers: ["a", "b"],
        featureCount: 2,
      });
      expect(hits).toEqual([
        [
          { layer: "a", id: 1, properties: { name: "one" }, source: one },
          { layer: "a", properties: {}, source: two },
          { layer: "b", id: 1, properties: { name: "one" }, source: one },
          { layer: "c", properties: {}, source: two },
          { layer: "d", properties: { wind: 12 }, source: { wind: 12 } },
          { layer: "e", properties: {}, source: "<b>Text</b>" },
        ],
      ]);
      expect(onMap).not.toHaveBeenCalled();
      expect(await element.featuresAt([0, 0])).toHaveLength(6);
    });

    it("lets clicks go on when the client cannot say what is there, or shows nothing", async () => {
      const { element, map, info, onMap } = await setupInfo(`layers="a" max-zoom="1"`);
      await click(map);
      expect(info).not.toHaveBeenCalled();
      element.client = fakeClient().client;
      element.maxZoom = 9;
      await settle();
      await click(map);
      expect(onMap).toHaveBeenCalledTimes(2);
      expect(await element.featuresAt([0, 0])).toEqual([]);
    });
  });
});
