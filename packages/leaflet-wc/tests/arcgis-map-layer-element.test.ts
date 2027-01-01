// @vitest-environment jsdom
import type { LeafletMap } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISMapLayerElement,
  InteractiveLayerElement,
  type LayerFeature,
  PopupElement,
} from "../src/index.js";
import { interactionsOf } from "../src/interactions.js";
import { mount, query } from "./helpers.js";

/** The size of a pixel at zoom 3, in meters. */
const PIXEL = 20037508.342789244 / 1024;
const SERVICE = "https://gis.example/rest/services/Roads/MapServer";

interface Ask {
  readonly url: URL;
  readonly path: string;
  readonly signal: AbortSignal | null | undefined;
  readonly parameters: Record<string, string>;
}

/** What the server answers, by the end of the path. */
type Answers = Record<string, (ask: Ask) => unknown>;

const sublayer = (id: number, name: string, more: object = {}) => ({
  id,
  name,
  parentLayerId: -1,
  defaultVisibility: true,
  subLayerIds: null,
  minScale: 0,
  maxScale: 0,
  ...more,
});

const DYNAMIC = {
  capabilities: "Map,Query,Data",
  copyrightText: 'Roads of <a href="https://x.example">X & Co</a> &lt;img id="bad"&gt;',
  singleFusedMapCache: false,
  maxImageWidth: 4096,
  maxImageHeight: 4096,
  layers: [
    sublayer(0, "Signs", { minScale: 100_000 }),
    sublayer(1, "Traffic", { subLayerIds: [2, 3, 4] }),
    sublayer(2, "Jams", { parentLayerId: 1 }),
    sublayer(3, "Works", { parentLayerId: 1, maxScale: 1_000_000_000 }),
    sublayer(4, "Plans", { parentLayerId: 1, defaultVisibility: false }),
    sublayer(5, "Roads"),
  ],
};

/** Levels of 256 pixels, of which the first is that of a zoom. */
const levels = (count: number, zoom = 0) =>
  Array.from({ length: count }, (_, level) => ({
    level,
    resolution: 156543.03392800014 / 2 ** (level + zoom),
    scale: 591657527.591555 / 2 ** (level + zoom),
  }));

const CACHED = {
  ...DYNAMIC,
  singleFusedMapCache: true,
  tileInfo: {
    rows: 256,
    cols: 256,
    origin: { x: -20037508.342787, y: 20037508.342787 },
    spatialReference: { wkid: 102100, latestWkid: 3857 },
    lods: levels(20),
  },
};

const asks: Ask[] = [];
let answers: Answers = {};
let log: string[] = [];
let size = { x: 200, y: 100 };
const bitmaps: { readonly close: ReturnType<typeof vi.fn> }[] = [];
const drawImage = vi.fn<(image: unknown, ...at: number[]) => void>();

const png = (): Response =>
  new Response(new Blob(["png"], { type: "image/png" }), {
    headers: { "content-type": "image/png" },
  });

beforeEach(() => {
  asks.length = 0;
  bitmaps.length = 0;
  log = [];
  size = { x: 200, y: 100 };
  answers = { MapServer: () => DYNAMIC, export: png, identify: () => ({ results: [] }) };
  drawImage.mockReset();
  // jsdom gives a map no size, and has neither images nor a canvas.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.x);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.y);
  const context = { clearRect() {}, save() {}, restore() {}, setTransform() {}, drawImage };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  vi.stubGlobal("devicePixelRatio", 1);
  vi.stubGlobal("createImageBitmap", async () => {
    const bitmap = { close: vi.fn<() => void>() };
    bitmaps.push(bitmap);
    return bitmap;
  });
  vi.stubGlobal("fetch", async (address: string, { signal }: RequestInit = {}) => {
    const url = new URL(address);
    const path = url.pathname.split("/").at(-1) ?? "";
    const ask = { url, path, signal, parameters: Object.fromEntries(url.searchParams) };
    asks.push(ask);
    const stopped = new Promise((_, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason));
    });
    const answer = await Promise.race([answers[path]?.(ask), stopped]);
    return answer instanceof Response ? answer : Response.json(answer);
  });
  vi.useFakeTimers();
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wait = (ms = 50) => vi.advanceTimersByTimeAsync(ms);
const asked = (path: string) => asks.filter((ask) => ask.path === path);
const last = (path: string): Record<string, string> => {
  const ask = asked(path).at(-1);
  if (!ask) throw new Error(`Expected a request for ${path}`);
  return ask.parameters;
};
const numbers = (text = "") => text.split(",").map(Number);
/** What is drawn: the left, top, width and height of each image since the last clear. */
const drawnAt = () => drawImage.mock.calls.map(([, ...at]) => at.map((value) => Math.round(value)));

async function setup(attributes = "", { map: view = `center="0, 0" zoom="3"`, inside = "" } = {}) {
  const root = mount(
    `<leaflet-map ${view}><leaflet-pane name="p">
      <leaflet-arcgis-map-layer url="${SERVICE}" ${attributes}>${inside}</leaflet-arcgis-map-layer>
    </leaflet-pane></leaflet-map>`,
  );
  const element = root.querySelector("leaflet-map");
  if (!element || !("leaflet" in element)) throw new Error("Expected a map");
  const map = element.leaflet as LeafletMap;
  const layer = query(root, "leaflet-arcgis-map-layer", ArcGISMapLayerElement);
  const errors: string[] = [];
  layer.leaflet?.on("error", ({ error }) => errors.push(String(error)));
  interactionsOf(map, { onError: (error) => errors.push(String(error)) });
  map.on("click", () => log.push("map"));
  await wait();
  return {
    map,
    layer,
    errors,
    pane: map.getPane("p") as HTMLElement,
    async click(clientX = 50, clientY = 40) {
      const at = { bubbles: true, cancelable: true, composed: true, detail: 1, clientX, clientY };
      map.getContainer().dispatchEvent(new MouseEvent("click", at));
      await wait();
    },
  };
}

/** Collects the hits of a layer. */
function hitsOf(layer: ArcGISMapLayerElement): (readonly LayerFeature[])[] {
  const hits: (readonly LayerFeature[])[] = [];
  layer.addEventListener("click", ({ hit }) => hits.push(hit));
  return hits;
}

describe("<leaflet-arcgis-map-layer>", () => {
  it("is a layer that needs a url", async () => {
    const { layer } = await setup();
    expect(customElements.get("leaflet-arcgis-map-layer")).toBe(ArcGISMapLayerElement);
    expect(layer).toBeInstanceOf(InteractiveLayerElement);
    layer.url = undefined;
    await wait();
    expect(layer.leaflet).toBeUndefined();
  });

  it("asks what the service is, and then for one image of the whole view", async () => {
    const { layer } = await setup();
    layer.url = `${SERVICE}/?token=abc`;
    asks.length = 0;
    drawImage.mockReset();
    await wait();
    expect(asks.map(({ url }) => url.pathname)).toEqual([
      "/rest/services/Roads/MapServer",
      "/rest/services/Roads/MapServer/export",
    ]);
    expect(asks[0]?.parameters).toEqual({ token: "abc", f: "json" });
    const { bbox, ...parameters } = last("export");
    expect(parameters).toEqual({
      token: "abc",
      bboxSR: "3857",
      imageSR: "3857",
      size: "240,120",
      dpi: "96",
      format: "png32",
      transparent: "true",
      f: "image",
    });
    // A tenth more than the map, on each side.
    for (const [index, pixels] of [-120, -60, 120, 60].entries()) {
      expect(numbers(bbox)[index]).toBeCloseTo(pixels * PIXEL, 2);
    }
    expect(drawnAt()).toEqual([[-20, -10, 240, 120]]);
  });

  it("asks for as many pixels as the screen has, and as the server can give", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    await setup();
    expect(last("export")).toMatchObject({ size: "480,240", dpi: "192" });
    answers["MapServer"] = () => ({ ...DYNAMIC, maxImageWidth: 120 });
    await setup();
    expect(last("export")).toMatchObject({ size: "120,60", dpi: "48" });
    expect(drawnAt().at(-1)).toEqual([-20, -10, 240, 120]);
  });

  it("shows the old image at its place until there is the new one", async () => {
    const { map, errors } = await setup();
    answers["export"] = async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 500);
      });
      return png();
    };
    drawImage.mockReset();
    map.panBy([30, 0], { animate: false });
    await wait(100);
    expect(asked("export")).toHaveLength(2);
    expect(drawnAt()).toEqual([[-50, -10, 240, 120]]);
    expect(bitmaps[0]?.close).not.toHaveBeenCalled();
    map.panBy([0, 20], { animate: false });
    await wait(100);
    expect(asked("export").map(({ signal }) => signal?.aborted)).toEqual([true, true, false]);
    // The one that was given up is no error, and does not take the old image away.
    expect(errors).toEqual([]);
    expect(drawnAt().at(-1)).toEqual([-50, -30, 240, 120]);
    expect(bitmaps[0]?.close).not.toHaveBeenCalled();
    drawImage.mockReset();
    await wait(600);
    expect(drawnAt()).toEqual([[-20, -10, 240, 120]]);
    expect(drawImage.mock.lastCall?.[0]).toBe(bitmaps.at(-1));
    expect(bitmaps[0]?.close).toHaveBeenCalledOnce();
    expect(bitmaps).toHaveLength(2);
  });

  it("scales the old image while it waits for that of another zoom", async () => {
    const { map } = await setup();
    answers["export"] = () => new Promise(() => {});
    drawImage.mockReset();
    map.setZoom(4, { animate: false });
    await wait();
    expect(drawnAt()).toEqual([[-140, -70, 480, 240]]);
  });

  it("does not ask twice for the same view", async () => {
    const { map } = await setup();
    map.fire("moveend");
    await wait();
    expect(asked("export")).toHaveLength(1);
  });

  it("asks for each side of the date line on its own", async () => {
    await setup("", { map: `center="0, 180" zoom="3"` });
    const boxes = asked("export").map(({ parameters }) =>
      numbers(parameters["bbox"]).map((value) => Math.round(value / PIXEL)),
    );
    expect(boxes).toEqual([
      [904, -60, 1024, 60],
      [-1024, -60, -904, 60],
    ]);
    expect(drawnAt().slice(-2)).toEqual([
      [-20, -10, 120, 120],
      [100, -10, 120, 120],
    ]);
  });

  it("asks once for the whole world, however often it is on the map, and not beyond the poles", async () => {
    size = { x: 1000, y: 400 };
    await setup("", { map: `center="0, 0" zoom="0"` });
    const whole = asked("export").filter(({ parameters }) => parameters["size"] === "256,256");
    expect(whole).toHaveLength(1);
    const world = [-1024, -1024, 1024, 1024];
    expect(numbers(whole[0]?.parameters["bbox"]).map((value) => Math.round(value / PIXEL))).toEqual(
      world,
    );
    const all = drawnAt();
    expect(all.filter(([, , width]) => width === 256)).toHaveLength(3);
    expect(all.every(([, top, , height]) => top === 72 && height === 256)).toBe(true);
  });

  it("is between its zooms only", async () => {
    const { map } = await setup(`min-zoom="3" max-zoom="4"`);
    drawImage.mockReset();
    map.setZoom(5, { animate: false });
    await wait();
    map.setZoom(2, { animate: false });
    await wait();
    expect(asked("export")).toHaveLength(1);
    expect(drawImage).not.toHaveBeenCalled();
    map.setZoom(4, { animate: false });
    await wait();
    expect(asked("export")).toHaveLength(2);
  });

  it("has its place in the pane before the server answers, and lets the pointer through", async () => {
    answers["MapServer"] = () => new Promise(() => {});
    const { layer, pane } = await setup(`opacity="0.5" z-index="7"`);
    const own = pane.firstElementChild;
    if (!(own instanceof HTMLElement)) throw new Error("Expected an element");
    expect(own.style).toMatchObject({ opacity: "0.5", zIndex: "7", pointerEvents: "none" });
    const { leaflet } = layer;
    layer.opacity = 1;
    layer.zIndex = 2;
    expect(own.style).toMatchObject({ opacity: "1", zIndex: "2" });
    expect(layer.leaflet).toBe(leaflet);
  });

  it("draws at the corner of the map", async () => {
    const { pane } = await setup();
    expect(pane.querySelector("canvas")?.style.position).toBe("absolute");
  });

  it("names the source of the service as text, unless it has an attribution", async () => {
    const { map, layer } = await setup();
    const control = () => map.attributionControl?.getContainer()?.innerHTML ?? "";
    expect(control()).toContain("Roads of X &amp; Co");
    expect(control()).not.toContain("x.example");
    expect(map.getContainer().querySelector("#bad")).toBeNull();
    layer.attribution = "Mine";
    await wait();
    expect(control()).toContain("Mine");
    expect(control()).not.toContain("X &amp; Co");
    layer.remove();
    expect(control()).not.toContain("Mine");
  });

  it("stops when it is removed, and knows the service when it is back", async () => {
    answers["export"] = () => new Promise(() => {});
    const { map, layer, pane } = await setup();
    const { leaflet } = layer;
    if (!leaflet) throw new Error("Expected a layer");
    leaflet.remove();
    expect(asked("export")[0]?.signal?.aborted).toBe(true);
    expect(pane.childElementCount).toBe(0);
    answers["export"] = png;
    leaflet.addTo(map);
    await wait();
    expect(asked("MapServer")).toHaveLength(1);
    expect(drawImage).toHaveBeenCalled();
    leaflet.remove();
    expect(bitmaps.at(-1)?.close).toHaveBeenCalled();

    answers["MapServer"] = () => new Promise(() => {});
    const { layer: other, errors } = await setup();
    other.remove();
    await wait();
    expect(asked("MapServer").at(-1)?.signal?.aborted).toBe(true);
    expect(errors).toEqual([]);
  });

  it("tells when it loads", async () => {
    const { layer, map } = await setup();
    for (const type of ["loading", "load"] as const) {
      layer.leaflet?.on(type, () => log.push(type));
    }
    map.panBy([30, 0], { animate: false });
    await wait();
    expect(log).toEqual(["loading", "load"]);
  });
});

describe("the sublayers of an ArcGIS map layer", () => {
  it("shows those that are given by id or name", async () => {
    const { layer } = await setup(`layers="5, Jams"`);
    const { leaflet } = layer;
    expect(last("export")["layers"]).toBe("show:5,2");
    layer.layers = "Traffic";
    await wait();
    expect(last("export")["layers"]).toBe("show:1");
    expect(layer.leaflet).toBe(leaflet);
    expect(asked("MapServer")).toHaveLength(1);
  });

  it("shows none with an empty list", async () => {
    const { layer, click, errors } = await setup(`layers=""`);
    hitsOf(layer);
    await click();
    expect(asks.map(({ path }) => path)).toEqual(["MapServer"]);
    expect(errors).toEqual([]);
    layer.layers = "5";
    await wait();
    expect(asked("export")).toHaveLength(1);
    drawImage.mockReset();
    layer.layers = "";
    await wait();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("reports a name that the service does not have", async () => {
    const { errors, layer } = await setup(`layers="Rivers"`);
    expect(asked("export")).toEqual([]);
    expect(errors).toEqual([expect.stringContaining(`"Rivers"`)]);
    layer.layers = "Roads";
    await wait();
    expect(asked("export")).toHaveLength(1);
  });

  it("sends other parameters along, also for clicks", async () => {
    const { layer, click } = await setup(`params='{"time": "2024", "dpi": 50}'`);
    layer.format = "jpg";
    layer.transparent = false;
    await wait();
    expect(last("export")).toMatchObject({
      time: "2024",
      dpi: "50",
      format: "jpg",
      transparent: "false",
    });
    hitsOf(layer);
    layer.params = { time: "2025", returnGeometry: false };
    await wait();
    expect(last("export")["time"]).toBe("2025");
    await click();
    expect(last("identify")).toMatchObject({ time: "2025", returnGeometry: "false" });
  });
});

/** The tiles in a pane, without the address of the service. */
const sources = (pane: HTMLElement) =>
  [...pane.querySelectorAll("img")].map(({ src }) => src.slice(SERVICE.length));

describe("an ArcGIS map layer with ready-made tiles", () => {
  it("shows the tiles of the service", async () => {
    answers["MapServer"] = () => CACHED;
    const { pane, map, layer } = await setup(`opacity="0.5"`);
    expect(asked("export")).toEqual([]);
    expect(new Set(sources(pane))).toEqual(
      new Set(["/tile/3/3/3", "/tile/3/3/4", "/tile/3/4/3", "/tile/3/4/4"]),
    );
    expect(map.attributionControl?.getContainer()?.textContent).toContain("X & Co");
    const tile = pane.querySelector("img");
    layer.opacity = 0.7;
    await wait();
    expect(pane.querySelector("img")).toBe(tile);
    layer.url = `${SERVICE}?token=a b`;
    await wait();
    expect(sources(pane)[0]).toMatch(/^\/tile\/3\/\d\/\d\?token=a(\+|%20)b$/);
  });

  it("finds the level of each zoom, and scales the last one that there is", async () => {
    answers["MapServer"] = () => ({
      ...CACHED,
      // The first levels are for zoom 2 to 9, of which the service has those to zoom 4.
      tileInfo: { ...CACHED.tileInfo, lods: levels(8, 2) },
      maxScale: 591657527.591555 / 2 ** 4,
    });
    const { pane, map } = await setup();
    expect(sources(pane)).toContain("/tile/1/3/3");
    map.setZoom(6, { animate: false });
    await wait(1000);
    expect(sources(pane).every((source) => source.startsWith("/tile/2/"))).toBe(true);
    map.setZoom(1, { animate: false });
    await wait(1000);
    expect(sources(pane)).toEqual([]);
  });

  it("knows the older numbers of web mercator", async () => {
    answers["MapServer"] = () => ({
      ...CACHED,
      tileInfo: { ...CACHED.tileInfo, spatialReference: { wkid: 102100 } },
    });
    const { pane } = await setup();
    expect(sources(pane)).toHaveLength(4);
  });

  it("asks for images when there are tiles only for each sublayer on its own", async () => {
    answers["MapServer"] = () => ({ ...CACHED, singleFusedMapCache: false });
    const { pane } = await setup();
    expect(sources(pane)).toEqual([]);
    expect(asked("export")).toHaveLength(1);
  });

  it.each([
    ["another system", { spatialReference: { wkid: 28992 } }],
    ["another origin", { origin: { x: -20037700, y: 30241100 } }],
    ["other levels", { lods: levels(20, 0.3) }],
    ["no levels", { lods: [] }],
  ])("asks for images when the tiles have %s", async (_, info) => {
    answers["MapServer"] = () => ({ ...CACHED, tileInfo: { ...CACHED.tileInfo, ...info } });
    const { pane } = await setup();
    expect(sources(pane)).toEqual([]);
    expect(asked("export")).toHaveLength(1);
  });

  it("asks for images of some sublayers, which are not in the tiles", async () => {
    answers["MapServer"] = () => CACHED;
    const { layer, pane } = await setup();
    layer.layers = "5";
    await wait();
    expect(sources(pane)).toEqual([]);
    expect(last("export")["layers"]).toBe("show:5");
    layer.layers = undefined;
    await wait();
    expect(sources(pane)).toHaveLength(4);
    layer.params = { time: "2024" };
    await wait();
    expect(sources(pane)).toEqual([]);
    expect(asked("export")).toHaveLength(2);
  });

  it("asks about the zoom of the tile for a click", async () => {
    answers["MapServer"] = () => ({ ...CACHED, maxScale: 591657527.591555 / 2 ** 2 });
    const { layer, click } = await setup();
    hitsOf(layer);
    await click();
    const [west = 0, , east = 0] = numbers(last("identify")["mapExtent"]);
    expect((east - west) / 101 / PIXEL).toBeCloseTo(2, 3);
  });
});

describe("the clicks of an ArcGIS map layer", () => {
  const results = [
    { layerId: 2, layerName: "Jams", attributes: { objectid: 7, km: 3 }, geometry: { x: 1, y: 2 } },
    { layerId: 2, layerName: "Jams", attributes: { km: 4 } },
    { layerId: 5, layerName: "Roads", attributes: { FID: "a1", name: "A1" } },
  ];

  it("asks the server, and has the features as the hit", async () => {
    answers["identify"] = () => ({ results });
    const { layer, click } = await setup();
    const hits = hitsOf(layer);
    await click();
    const { geometry, mapExtent, maxAllowableOffset, ...parameters } = last("identify");
    expect(parameters).toEqual({
      geometryType: "esriGeometryPoint",
      sr: "3857",
      imageDisplay: "101,101,96",
      tolerance: "3",
      layers: "visible",
      returnGeometry: "true",
      returnFieldName: "true",
      returnUnformattedValues: "true",
      f: "json",
    });
    const [x = 0, y = 0] = numbers(geometry);
    expect([x / PIXEL, y / PIXEL].map(Math.round)).toEqual([-50, 10]);
    const extent = numbers(mapExtent).map((value, index) => (value - (index % 2 ? y : x)) / PIXEL);
    for (const [index, pixels] of [-50.5, -50.5, 50.5, 50.5].entries()) {
      expect(extent[index]).toBeCloseTo(pixels, 3);
    }
    expect(Number(maxAllowableOffset)).toBeCloseTo(PIXEL, 2);
    expect(hits).toEqual([
      [
        { layer: "Jams", id: 7, properties: { objectid: 7, km: 3 }, source: results[0] },
        { layer: "Jams", properties: { km: 4 }, source: results[1] },
        { layer: "Roads", id: "a1", properties: { FID: "a1", name: "A1" }, source: results[2] },
      ],
    ]);
    expect(log).toEqual([]);
  });

  it("lets the click go on when there is nothing", async () => {
    const { layer, click } = await setup();
    hitsOf(layer);
    await click();
    expect(asked("identify")).toHaveLength(1);
    expect(log).toEqual(["map"]);
  });

  it("does not ask a service that cannot answer, nor before it is known, nor where nothing is shown", async () => {
    answers["MapServer"] = () => ({ ...DYNAMIC, capabilities: "Map" });
    const closed = await setup();
    hitsOf(closed.layer);
    await closed.click();
    answers["MapServer"] = () => DYNAMIC;
    const far = await setup(`max-zoom="2"`);
    hitsOf(far.layer);
    await far.click();
    answers["MapServer"] = () => new Promise(() => {});
    const waiting = await setup();
    hitsOf(waiting.layer);
    await waiting.click();
    expect(asked("identify")).toEqual([]);
    expect(log).toEqual(["map", "map", "map"]);
  });

  it("asks the sublayers that are shown at the scale", async () => {
    const { layer, click, map } = await setup(`layers="Signs,Traffic,5"`);
    hitsOf(layer);
    await click();
    // Signs are for a closer look, and Works for one from afar. A group that is asked for shows also
    // what the service hides at first, such as Plans.
    expect(last("identify")["layers"]).toBe("all:2,4,5");
    map.setZoom(12, { animate: false });
    await wait();
    await click();
    expect(last("identify")["layers"]).toBe("all:2,4,5");
    map.setZoom(13, { animate: false });
    await wait();
    await click();
    expect(last("identify")["layers"]).toBe("all:0,2,4,5");
    layer.layers = "Works";
    await wait();
    await click();
    expect(asked("identify")).toHaveLength(3);
  });

  it("can ask the topmost only, or others, and how close", async () => {
    answers["identify"] = () => ({ results });
    const { layer, click, errors } = await setup(`query-layers="top" tolerance="9"`);
    const { leaflet } = layer;
    const hits = hitsOf(layer);
    await click();
    expect(hits[0]?.map(({ layer: name }) => name)).toEqual(["Jams", "Jams"]);
    expect(last("identify")).toMatchObject({ layers: "visible", tolerance: "9" });
    layer.queryLayers = "Plans,0";
    await wait();
    await click();
    expect(last("identify")["layers"]).toBe("all:4,0");
    expect(layer.leaflet).toBe(leaflet);
    layer.queryLayers = "Nope";
    await click();
    expect(errors.at(-1)).toContain(`"Nope"`);
    expect(log).toEqual(["map"]);
  });

  it("knows each copy of the world", async () => {
    const { layer, click } = await setup("", { map: `center="0, 360" zoom="3"` });
    hitsOf(layer);
    await click();
    expect(Math.round((numbers(last("identify")["geometry"])[0] ?? 0) / PIXEL)).toBe(-50);
  });

  it("opens its popup, and can be asked without a click", async () => {
    answers["identify"] = () => ({ results });
    const { layer, click } = await setup("", { inside: "<leaflet-popup>Road</leaflet-popup>" });
    await click();
    expect(query(layer, "leaflet-popup", PopupElement).open).toBe(true);
    const { signal } = new AbortController();
    expect(await layer.featuresAt([0, 0], { signal })).toHaveLength(3);
    expect(asked("identify").at(-1)?.signal).toBe(signal);
    layer.remove();
    expect(await layer.featuresAt([0, 0])).toEqual([]);
  });
});

describe("the errors of an ArcGIS map layer", () => {
  const error = { code: 499, message: "Token Required", details: [] };

  it.each([
    ["Token Required (499)", () => ({ error })],
    ["Token Required (499)", () => Response.json({ error }, { status: 401 })],
    ["404", () => new Response("<html></html>", { status: 404 })],
    ["JSON", () => new Response("<html></html>")],
    ["JSON", () => []],
  ])(
    "reports %s for a service that cannot be shown, and leaves the map alone",
    async (text, answer) => {
      answers["MapServer"] = answer;
      const { click, errors, layer } = await setup();
      hitsOf(layer);
      await click();
      expect(log).toEqual(["map"]);
      expect(asks).toHaveLength(1);
      expect(errors).toEqual([expect.stringContaining(text)]);
    },
  );

  it("has them in the console when nobody listens", async () => {
    const onError = vi.spyOn(console, "error").mockImplementation(() => {});
    answers["MapServer"] = () => ({ error });
    mount(
      `<leaflet-map center="0, 0" zoom="3"><leaflet-arcgis-map-layer url="${SERVICE}"></leaflet-arcgis-map-layer></leaflet-map>`,
    );
    await wait();
    expect(String(onError.mock.lastCall)).toContain("Token Required (499)");
  });

  it("needs a map whose system has a number", async () => {
    const { errors } = await setup("", { map: `center="0, 0" zoom="3" crs="Simple"` });
    expect(errors).toEqual([expect.stringContaining("EPSG")]);
  });

  it("reports an image that fails, and shows nothing in its place", async () => {
    const { map, errors } = await setup();
    answers["export"] = () => ({ error });
    map.panBy([30, 0], { animate: false });
    await wait();
    drawImage.mockReset();
    map.fire("moveend");
    await wait();
    expect(drawImage).not.toHaveBeenCalled();
    expect(errors).toEqual([expect.stringContaining("Token Required (499)")]);
    answers["export"] = () => new Response("Gone", { status: 503 });
    map.panBy([30, 0], { animate: false });
    await wait();
    expect(errors[1]).toContain("503");
    answers["export"] = png;
    map.panBy([30, 0], { animate: false });
    await wait();
    expect(drawImage).toHaveBeenCalled();
  });

  it("reports a question that fails, which is no hit", async () => {
    answers["identify"] = () => ({ error });
    const { layer, click, errors } = await setup();
    const hits = hitsOf(layer);
    await click();
    expect(hits).toEqual([]);
    expect(log).toEqual(["map"]);
    expect(errors).toEqual([expect.stringContaining("Token Required (499)")]);
  });
});

describe("the types of ArcGISMapLayerElement", () => {
  it("has features as the hit", () => {
    new ArcGISMapLayerElement().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<readonly LayerFeature[]>();
    });
    new ArcGISMapLayerElement<{ id: number }>().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<{ id: number }>();
    });
  });
});
