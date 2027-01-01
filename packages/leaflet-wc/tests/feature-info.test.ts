// @vitest-environment jsdom
import { type LatLng, type LeafletMap, type Point } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type LayerFeature,
  type LayerHitEvent,
  PopupElement,
  type TileLayerElement,
  WMSTileLayerElement,
  type WMSWorkerLayerElement,
} from "../src/index.js";
import { type HitTestContext, interactionsOf } from "../src/interactions.js";
import { leafletOf, mount, query, settle } from "./helpers.js";

/** Half the width of the world in web mercator, in meters. */
const HALF = 20037508.342789244;
/** The width of a tile at zoom 3, in meters. */
const TILE = HALF / 4;

/** Keeps the features of one kind only. */
class RoadsElement extends WMSTileLayerElement {
  override async hitTest(_point: Point, context: HitTestContext) {
    const features = await this.featuresAt(context.latlng, context);
    const roads = features.filter(({ properties }) => properties["kind"] === "road");
    return roads.length > 0 && roads;
  }
}
customElements.define("roads-layer", RoadsElement);

/** Reads answers itself. */
class TextElement extends WMSTileLayerElement {
  override readInfo(text: string) {
    return [{ properties: { from: this.id }, source: text }];
  }
}
customElements.define("text-layer", TextElement);

const ask = vi.fn<(url: URL, init: RequestInit) => Response | Promise<Response>>();
let log: string[] = [];

const answer = (body: unknown, type = "application/json", status = 200): Response =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": type },
  });
const feature = (id: unknown, properties: object = {}) => ({
  type: "Feature",
  id,
  properties,
  geometry: null,
});
const collection = (...features: readonly object[]) => ({ type: "FeatureCollection", features });

beforeEach(() => {
  log = [];
  // jsdom gives a map no size.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
  ask.mockReset().mockImplementation(() => answer(collection(feature("roads.1", { name: "A1" }))));
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => ask(new URL(url), init));
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const AT = { bubbles: true, cancelable: true, composed: true, clientX: 50, clientY: 40, detail: 1 };

/** A map with a WMS layer. What is at 50, 40 is in the tile 3, 3 of zoom 3, at its pixel 206, 246. */
function setup(attributes = "", { zoom = 3, tag = "leaflet-wms-tile-layer", inside = "" } = {}) {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="${zoom}"><leaflet-pane name="p">
      <${tag} url="https://wms.example/ows" layers="roads" ${attributes}>${inside}</${tag}>
    </leaflet-pane></leaflet-map>`,
  );
  const element = root.querySelector("leaflet-map");
  if (!element || !("leaflet" in element)) throw new Error("Expected a map");
  const map = element.leaflet as LeafletMap;
  const errors: string[] = [];
  interactionsOf(map, { onError: (error) => errors.push(String(error)) });
  const ground = map.getContainer();
  map.on("click", () => log.push("map"));
  return {
    map,
    errors,
    layer: query(root, tag, WMSTileLayerElement),
    async click(type = "click", init: MouseEventInit = {}) {
      ground.dispatchEvent(new MouseEvent(type, { ...AT, ...init }));
      await settle();
      await settle();
    },
  };
}

/** Clicks once for each answer, one after the other. */
async function clickFor(click: () => Promise<void>, answers: readonly Response[]): Promise<void> {
  const [first, ...rest] = answers;
  if (first) {
    ask.mockImplementationOnce(() => first);
    await click();
    await clickFor(click, rest);
  }
}

/** Collects the hits of a layer. */
function hitsOf(layer: WMSTileLayerElement): LayerHitEvent<readonly LayerFeature[]>["hit"][] {
  const hits: LayerHitEvent<readonly LayerFeature[]>["hit"][] = [];
  layer.addEventListener("click", ({ hit }) => hits.push(hit));
  return hits;
}

/** The parameters of the last request, with names in lower case. */
function asked(): Record<string, string> {
  const url = ask.mock.lastCall?.[0];
  if (!url) throw new Error("Expected a request");
  const parameters = [...url.searchParams].map(([name, value]) => [name.toLowerCase(), value]);
  const names = parameters.map(([name]) => name);
  expect(names).toEqual([...new Set(names)]);
  return Object.fromEntries(parameters);
}

const boxOf = ({ bbox = "" }: Record<string, string>) => bbox.split(",").map(Number);

describe("a WMS tile layer with a listener for clicks", () => {
  it("asks the server about the tile that is shown, and has the features as the hit", async () => {
    const { layer, click } = setup(`styles="plain" params='{"TIME": "2024-01-01"}'`);
    const hits = hitsOf(layer);
    await click();
    expect(ask).toHaveBeenCalledOnce();
    expect(ask.mock.lastCall?.[0].href).toMatch(/^https:\/\/wms\.example\/ows\?/);
    const { bbox: _, ...parameters } = asked();
    expect(parameters).toEqual({
      service: "WMS",
      request: "GetFeatureInfo",
      version: "1.1.1",
      layers: "roads",
      styles: "plain",
      format: "image/jpeg",
      transparent: "false",
      srs: "EPSG:3857",
      width: "256",
      height: "256",
      time: "2024-01-01",
      query_layers: "roads",
      info_format: "application/json",
      feature_count: "10",
      x: "206",
      y: "246",
    });
    for (const [index, value] of [-TILE, 0, 0, TILE].entries()) {
      expect(boxOf(asked())[index]).toBeCloseTo(value, 3);
    }
    expect(hits).toEqual([
      [
        {
          layer: "roads",
          id: "roads.1",
          properties: { name: "A1" },
          source: feature("roads.1", { name: "A1" }),
        },
      ],
    ]);
    expect(log).toEqual([]);
  });

  it("writes the request as version 1.3.0 and the server want it", async () => {
    const { layer, click } = setup(
      `version="1.3.0" crs="EPSG4326" uppercase params='{"EXCEPTIONS": "INIMAGE"}'`,
    );
    layer.url = "https://wms.example/ows?map=a.map&Request=GetMap";
    hitsOf(layer);
    await click();
    expect(asked()).toMatchObject({ map: "a.map", crs: "EPSG:4326", i: "206", j: "246" });
    expect(asked()).not.toHaveProperty("x");
    expect(asked()).not.toHaveProperty("exceptions");
    expect(ask.mock.lastCall?.[0].search).toContain("QUERY_LAYERS=roads");
    // The latitude is first.
    expect(boxOf(asked())[1]).toBeCloseTo(-45);
    expect(boxOf(asked())[3]).toBeCloseTo(0);
  });

  it("has options for what to ask, which keep the tiles", async () => {
    const { layer, click } = setup(`layers="roads,rivers"`);
    layer.layers = "roads,rivers";
    const { leaflet } = layer;
    hitsOf(layer);
    layer.setAttribute("info-format", "application/geo+json");
    layer.setAttribute("query-layers", "rivers");
    layer.setAttribute("feature-count", "3");
    await settle();
    await click();
    expect(asked()).toMatchObject({
      layers: "roads,rivers",
      query_layers: "rivers",
      info_format: "application/geo+json",
      feature_count: "3",
    });
    expect(layer.leaflet).toBe(leaflet);
  });

  it("asks for the pixel of the image, also when it is scaled", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const retina = setup("detect-retina");
    hitsOf(retina.layer);
    await retina.click();
    // Tiles of 128 pixels have images of 256.
    expect(asked()).toMatchObject({ width: "256", x: "156", y: "236" });
    vi.stubGlobal("devicePixelRatio", 1);
    document.body.innerHTML = "";

    const scaled = setup(`max-native-zoom="2"`);
    hitsOf(scaled.layer);
    await scaled.click();
    expect(boxOf(asked())[0]).toBeCloseTo(-2 * TILE, 3);
    expect(asked()).toMatchObject({ x: "231", y: "251" });
  });

  it("lets the click go on when there is nothing", async () => {
    const { layer, click, errors } = setup();
    const hits = hitsOf(layer);
    await clickFor(click, [answer(collection()), answer(""), answer(" \n")]);
    expect(hits).toEqual([]);
    expect(log).toEqual(["map", "map", "map"]);
    expect(errors).toEqual([]);
  });

  it("does not ask without a listener, nor for events that cannot wait", async () => {
    const { layer, click } = setup();
    await click();
    expect(log).toEqual(["map"]);
    const types = ["dblclick", "pointerover", "pointermove", "pointerdown"] as const;
    for (const type of types) {
      layer.addEventListener(type, () => log.push(type));
    }
    await Promise.all(types.map((type) => click(type)));
    expect(ask).not.toHaveBeenCalled();
    layer.addEventListener("contextmenu", ({ hit }) => log.push(`menu ${hit.length}`));
    await click("contextmenu");
    expect(log).toEqual(["map", "menu 1"]);
  });

  it.each([
    ["at a zoom without tiles", `max-zoom="2"`, 3, 0],
    ["below the lowest zoom", `min-zoom="4"`, 3, 0],
    ["outside of its bounds", `bounds="10, 10, 20, 20"`, 3, 0],
    ["next to the only world", "no-wrap", 0, -120],
  ])("does not ask %s, and does not hold the click back", (_, attributes, zoom, x) => {
    const { layer, map } = setup(attributes, { zoom });
    hitsOf(layer);
    const click = new MouseEvent("click", { ...AT, clientX: 50 + x });
    map.getContainer().dispatchEvent(click);
    expect(log).toEqual(["map"]);
    expect(ask).not.toHaveBeenCalled();
  });

  it("asks where a tile reaches over its bounds, and in each copy of the world", async () => {
    const { layer, click } = setup(`bounds="1, -20, 20, -10"`);
    hitsOf(layer);
    await click();
    const box = boxOf(asked());
    // At zoom 3, the world is 2048 pixels wide.
    await click("click", { clientX: 50 - 2048 });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(boxOf(asked())[0]).toBeCloseTo(box[0] ?? 0, 3);
  });

  it("says which layer a feature is of, as far as the answer does", async () => {
    const { layer, click } = setup();
    layer.layers = "ne:road,topp:roads,group";
    const hits = hitsOf(layer);
    ask.mockImplementation(() =>
      answer(collection(feature("roads.1"), feature("road.1"), feature("x.1"), feature(7))),
    );
    await click();
    expect(hits[0]?.map(({ layer: name, id }) => [name, id])).toEqual([
      ["topp:roads", "roads.1"],
      ["ne:road", "road.1"],
      [undefined, "x.1"],
      [undefined, 7],
    ]);
    // An image has features without an id.
    layer.layers = "radar";
    ask.mockImplementation(() => answer(collection(feature("", { Band1: 0 }))));
    await click();
    expect(hits[1]).toMatchObject([{ layer: "radar", properties: { Band1: 0 } }]);
    expect(hits[1]?.[0]).not.toHaveProperty("id");
  });

  it("reports an answer that cannot be read, and lets the click go on", async () => {
    const { layer, click, errors } = setup();
    const hits = hitsOf(layer);
    const exception = `<ServiceExceptionReport><ServiceException code="X">\n No such &#39;layer&#39; </ServiceException></ServiceExceptionReport>`;
    const wrong = [
      answer(exception, "text/xml"),
      answer(exception, "text/xml", 400),
      // What a MapServer gives for two layers.
      answer(`${JSON.stringify(collection(feature("a.1")))}\nContent-Type: text/xml\n${exception}`),
      answer(`<ServiceException code="LayerNotQueryable"/>`, "text/xml"),
      answer("Gone", "text/plain", 503),
      answer("<html></html>", "text/html"),
      answer({ error: "Nope" }),
    ];
    await clickFor(click, wrong);
    expect(errors.slice(0, 3).every((error) => error.endsWith(": No such 'layer'"))).toBe(true);
    expect(errors[3]).toContain("LayerNotQueryable");
    expect(errors[4]).toContain("503");
    expect(errors[5]).toContain("text/html");
    expect(errors[5]).toContain("readInfo");
    expect(errors).toHaveLength(wrong.length);
    expect(hits).toEqual([]);
    expect(log).toEqual(wrong.map(() => "map"));
  });

  it("can read other answers with readInfo", async () => {
    const { layer, click, errors } = setup();
    const { leaflet } = layer;
    const hits = hitsOf(layer);
    layer.infoFormat = "text/html";
    layer.readInfo = (text, type) => [{ properties: { type }, source: text }];
    await settle();
    expect(layer.leaflet).toBe(leaflet);
    ask.mockImplementation(() => answer("<b>A1</b>", "text/html"));
    await click();
    expect(hits).toEqual([
      [{ layer: "roads", properties: { type: "text/html" }, source: "<b>A1</b>" }],
    ]);
    layer.readInfo = async () => [];
    await click();
    layer.readInfo = () => {
      throw new Error("Not today");
    };
    await click();
    expect(log).toEqual(["map", "map"]);
    expect(errors).toEqual(["Error: Not today"]);
  });

  it("can read them in a class that extends it", async () => {
    const { layer, click } = setup(`id="text"`, { tag: "text-layer" });
    const hits = hitsOf(layer);
    ask.mockImplementationOnce(() => answer("A1", "text/plain"));
    await click();
    expect(hits).toEqual([[{ layer: "roads", properties: { from: "text" }, source: "A1" }]]);
  });

  it("uses its own hitTest in place of the server", async () => {
    const { layer, click } = setup();
    const own = [{ properties: { name: "own" }, source: undefined }];
    const hits = hitsOf(layer);
    layer.hitTest = () => own;
    await click();
    expect(hits).toEqual([own]);
    expect(ask).not.toHaveBeenCalled();
    Object.assign(layer, { hitTest: undefined });
    await settle();
    await click();
    expect(ask).toHaveBeenCalledOnce();
  });

  it("is a class to extend, such as to leave features out", async () => {
    const { layer, click } = setup("", { tag: "roads-layer" });
    const hits = hitsOf(layer);
    ask.mockImplementationOnce(() => answer(collection(feature("a.1", { kind: "river" }))));
    await click();
    expect(log).toEqual(["map"]);
    ask.mockImplementationOnce(() =>
      answer(collection(feature("a.1", { kind: "river" }), feature("a.2", { kind: "road" }))),
    );
    await click();
    expect(hits.map((hit) => hit.map(({ id }) => id))).toEqual([["a.2"]]);
  });

  it("stops a request that is not needed any more, without an error", async () => {
    const { layer, click, errors } = setup(`give-up-after="5"`);
    hitsOf(layer);
    const signals: (AbortSignal | null | undefined)[] = [];
    ask.mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signals.push(signal);
          signal?.addEventListener("abort", () => reject(signal.reason));
        }),
    );
    await click();
    await vi.waitFor(() => expect(log).toEqual(["map"]));
    expect(signals.map((signal) => signal?.aborted)).toEqual([true]);
    expect(errors).toEqual([]);
  });

  it("sends cookies and the referrer as for the tiles", async () => {
    const { layer, click } = setup(`cross-origin="use-credentials" referrer-policy="no-referrer"`);
    hitsOf(layer);
    await click();
    expect(ask.mock.lastCall?.[1]).toMatchObject({
      credentials: "include",
      referrerPolicy: "no-referrer",
    });
    layer.crossOrigin = true;
    layer.referrerPolicy = false;
    await settle();
    await click();
    expect(ask.mock.lastCall?.[1]).not.toHaveProperty("credentials");
    expect(ask.mock.lastCall?.[1]).not.toHaveProperty("referrerPolicy");
  });

  it("opens its popup at a click on a feature only", async () => {
    const { layer, map, click } = setup("", { inside: "<leaflet-popup>Road</leaflet-popup>" });
    const popup = query(layer, "leaflet-popup", PopupElement);
    ask.mockImplementationOnce(() => answer(collection()));
    await click();
    expect(popup.open).not.toBe(true);
    await click();
    expect(popup.open).toBe(true);
    const at = leafletOf(popup).getLatLng();
    expect(at && map.latLngToContainerPoint(at).x).toBeCloseTo(50, 0);
  });
});

describe("featuresAt", () => {
  it("asks without a click", async () => {
    const { layer } = setup();
    const { signal } = new AbortController();
    const features = await layer.featuresAt([0, 0], { signal });
    expect(features.map(({ id }) => id)).toEqual(["roads.1"]);
    expect(ask.mock.lastCall?.[1].signal).toBe(signal);
    ask.mockImplementationOnce(() => answer("", "text/plain", 500));
    await expect(layer.featuresAt([0, 0])).rejects.toThrow("500");
  });

  it("gives nothing where the layer shows nothing", async () => {
    const { layer } = setup(`max-zoom="1"`);
    expect(await layer.featuresAt([0, 0])).toEqual([]);
    layer.remove();
    expect(await layer.featuresAt([0, 0])).toEqual([]);
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("the types of feature info", () => {
  it("has features as the hit of WMS layers only", () => {
    type HitOf<E extends { hitTest?: unknown }> = Awaited<
      ReturnType<Extract<E["hitTest"], (...args: never[]) => unknown>>
    >;
    expectTypeOf<HitOf<WMSTileLayerElement>>().toEqualTypeOf<
      readonly LayerFeature[] | undefined | null | false
    >();
    expectTypeOf<HitOf<WMSWorkerLayerElement>>().toEqualTypeOf<
      readonly LayerFeature[] | undefined | null | false
    >();
    expectTypeOf<HitOf<TileLayerElement>>().toEqualTypeOf<unknown>();
    expectTypeOf<WMSTileLayerElement["featuresAt"]>().toBeCallableWith({} as LatLng, {});
    new WMSTileLayerElement().addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<readonly LayerFeature[]>();
    });
  });
});
