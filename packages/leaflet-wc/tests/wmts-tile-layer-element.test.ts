// @vitest-environment jsdom
import { type CRS, EPSG3857, EPSG4326, EPSG900913, type LeafletMap, TileLayer } from "leaflet";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  defineLeafletElements,
  type LayerFeature,
  MapElement,
  TileLayerElement,
} from "../src/index.js";
import { interactionsOf } from "../src/interactions.js";
import type { LeafletElements } from "../src/react.js";
import { defineWMTSElement, WMTSTileLayerElement } from "../src/wmts.js";
import { leafletOf, mount, query, settle } from "./helpers.js";
import {
  asks,
  capabilities,
  HALF,
  infoAsks,
  layer,
  levels,
  limit,
  matrixSet,
  server,
  upTo,
  useWMTS,
  WEB,
} from "./wmts-server.js";

defineWMTSElement();
useWMTS();

/** An answer that comes when the test says so. */
function late(): { readonly answer: (response: Response) => void } {
  const waiting: ((response: Response) => void)[] = [];
  server.describe = () =>
    new Promise((resolve) => {
      waiting.push(resolve);
    });
  return {
    answer(response) {
      for (const give of waiting) give(response);
    },
  };
}

const URL_OF_SERVER = "https://wmts.example/service";
/** So that no test gets the description of another one. */
let tests = 0;

/** A map of 200 x 100 pixels around 0, 0, which needs the tiles 3 and 4 in both directions at zoom 3. */
async function setup(attributes = "", { zoom = 3, crs = EPSG3857 as typeof CRS } = {}) {
  tests += 1;
  const root = mount(
    `<leaflet-map center="0, 0" zoom="${zoom}" fade-animation="false"><leaflet-pane name="p"></leaflet-pane></leaflet-map>`,
  );
  const mapElement = query(root, "leaflet-map", MapElement);
  mapElement.crs = crs;
  await settle();
  const map: LeafletMap = leafletOf(mapElement);
  const pane = query(root, "leaflet-pane", HTMLElement);
  pane.innerHTML = `<leaflet-wmts-tile-layer ${attributes} url="${URL_OF_SERVER}/${tests}" layer="roads"></leaflet-wmts-tile-layer>`;
  const element = query(pane, "leaflet-wmts-tile-layer", WMTSTileLayerElement);
  const errors: string[] = [];
  const logged = vi.spyOn(console, "error").mockImplementation((error) => {
    errors.push(error instanceof Error ? error.message : String(error));
  });
  interactionsOf(map, { onError: (error) => errors.push(String(error)) });
  await settle();
  const ground = map.getContainer();
  const images = () => [...ground.querySelectorAll<HTMLImageElement>("img.leaflet-tile")];
  return {
    root,
    map,
    pane,
    element,
    errors,
    logged,
    ground,
    images,
    /** The addresses of the images, without the server. */
    urls: () => images().map(({ src }) => src.replace("https://tiles.example/", "")),
    async zoomTo(next: number) {
      map.setZoom(next, { animate: false });
      await settle();
    },
    async click(init: MouseEventInit = {}) {
      const at = { bubbles: true, cancelable: true, detail: 1, clientX: 50, clientY: 40, ...init };
      ground.dispatchEvent(new MouseEvent("click", at));
      await settle();
      await settle();
    },
  };
}

const MIDDLE = ["3/3/3.png", "3/3/4.png", "3/4/3.png", "3/4/4.png"];
const middle = (path = "day/web/") => MIDDLE.map((tile) => path + tile);

/** Levels for the zooms of Leaflet in degrees, in which the first one has two tiles. */
const degrees = (corner: string, factor = 1) =>
  upTo(6).map((zoom) => ({
    id: String(zoom),
    scale: (279541132.0143589 / 2 ** zoom) * factor,
    corner,
    size: 256,
  }));

/** Listens to the layer and the map. */
const listen = ({ element, map }: Awaited<ReturnType<typeof setup>>) => {
  const log: unknown[] = [];
  element.addEventListener("click", ({ hit }) => log.push(hit));
  map.on("click", () => log.push("map"));
  return log;
};

const report = (inside: string) =>
  new Response(
    `<ows:ExceptionReport xmlns:ows="http://www.opengis.net/ows/1.1"><ows:Exception exceptionCode="InvalidParameterValue" locator="I">${inside}</ows:Exception></ows:ExceptionReport>`,
    { status: 400 },
  );

/** The parameters of a request. Their case does not matter to a server. */
const parametersOf = (url: URL | undefined): Record<string, string> =>
  Object.fromEntries(
    [...(url?.searchParams ?? [])].map(([name, value]) => [name.toLowerCase(), value]),
  );

describe("<leaflet-wmts-tile-layer>", () => {
  it("is defined on its own, since it needs other packages", () => {
    expect(WMTSTileLayerElement.elementName).toBe("leaflet-wmts-tile-layer");
    expect(customElements.get("leaflet-wmts-tile-layer")).toBe(WMTSTileLayerElement);
    expect(document.createElement("leaflet-wmts-tile-layer")).toBeInstanceOf(TileLayerElement);
    expect(defineWMTSElement).not.toThrow();

    const define = vi.fn<CustomElementRegistry["define"]>();
    defineWMTSElement({ get: () => undefined, define });
    expect(define.mock.calls).toEqual([["leaflet-wmts-tile-layer", WMTSTileLayerElement]]);
    define.mockReset();
    defineLeafletElements({ get: () => undefined, define });
    expect(define.mock.calls.map(([name]) => name)).not.toContain("leaflet-wmts-tile-layer");
  });

  it("has the types of its options, its hit and its tag in React", () => {
    expectTypeOf<WMTSTileLayerElement["layer"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<WMTSTileLayerElement["dimensions"]>().toEqualTypeOf<
      Readonly<Record<string, string | number | boolean>> | undefined
    >();
    const element = document.createElement("div") as unknown as WMTSTileLayerElement;
    element.addEventListener("click", ({ hit }) => {
      expectTypeOf(hit).toEqualTypeOf<readonly LayerFeature[]>();
    });
    type Props = LeafletElements["leaflet-wmts-tile-layer"];
    expectTypeOf<Props["layerStyle"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<Props>().not.toHaveProperty("featuresAt");
  });

  it("shows the tiles that fit to the map, as the server describes them", async () => {
    const { element, urls, errors, pane } = await setup();
    expect(asks.map(({ url }) => url.href)).toEqual([
      `${URL_OF_SERVER}/${tests}?SERVICE=WMTS&REQUEST=GetCapabilities&ACCEPTVERSIONS=1.0.0`,
    ]);
    expect(element.leaflet).toBeInstanceOf(TileLayer);
    expect(urls()).toEqual(middle());
    expect(errors).toEqual([]);
    expect(pane.textContent).toBe("");
  });

  it("needs a url and a layer", async () => {
    const { element, urls } = await setup();
    element.layer = undefined;
    await settle();
    expect(element.leaflet).toBeUndefined();
    element.layer = "roads";
    expect(element.leaflet).toBeDefined();
    element.url = undefined;
    await settle();
    expect(element.leaflet).toBeUndefined();
    expect(urls()).toEqual([]);
  });

  it("takes the address of the description too, and adds other parameters", async () => {
    const { element } = await setup(`params='{"key": "a b"}'`);
    const addresses = [
      "https://a.example/1.0.0/WMTSCapabilities.xml",
      "https://a.example/wmts?Request=GetCapabilities",
      "/wmts?map=1",
    ];
    asks.length = 0;
    element.url = addresses[0];
    await settle();
    element.url = addresses[1];
    await settle();
    element.url = addresses[2];
    await settle();
    expect(asks.map(({ url }) => url.href)).toEqual([
      "https://a.example/1.0.0/WMTSCapabilities.xml?key=a+b",
      "https://a.example/wmts?Request=GetCapabilities&key=a+b",
      `${document.baseURI.replace(/\/$/, "")}/wmts?map=1&SERVICE=WMTS&REQUEST=GetCapabilities&ACCEPTVERSIONS=1.0.0&key=a%20b`,
    ]);
  });

  it("fills in its address with url-values", async () => {
    const { element, errors } = await setup();
    asks.length = 0;
    element.url = "https://{host}.example/{key}/wmts";
    element.urlValues = { host: "a", key: "secret" };
    await settle();
    expect(asks.map(({ url }) => url.origin + url.pathname)).toEqual([
      "https://a.example/secret/wmts",
    ]);

    element.urlValues = { host: "b", key: "secret" };
    await settle();
    expect(asks.map(({ url }) => url.origin)).toEqual(["https://a.example", "https://b.example"]);
    expect(errors).toEqual([]);

    element.urlValues = { host: "b", key: undefined };
    await settle();
    expect(element.leaflet).toBeUndefined();
    expect(asks).toHaveLength(2);
  });

  it("asks with parameters when the server has no templates", async () => {
    server.describe = () => new Response(capabilities(layer({ template: "" })));
    const { images } = await setup(`params='{"key": "secret"}'`);
    const { origin, searchParams } = new URL(images()[0]?.src ?? "");
    expect(origin).toBe("https://kvp.example");
    expect(Object.fromEntries(searchParams)).toMatchObject({
      REQUEST: "GetTile",
      LAYER: "roads",
      STYLE: "day",
      FORMAT: "image/png",
      TILEMATRIXSET: "web",
      TILEMATRIX: "3",
      key: "secret",
    });
  });

  it("takes the style, the format, the dimensions and the matrix set that are asked for", async () => {
    server.describe = () =>
      new Response(
        capabilities(
          layer({
            template:
              "https://tiles.example/{Style}/{Time}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}",
            dimensions: { Time: "2026-01-01" },
            links: { web: "", other: "" },
          }),
          WEB + matrixSet("other", "EPSG:3857", levels(upTo(6))),
        ),
      );
    const { element, urls } = await setup();
    expect(urls()).toEqual(middle("day/2026-01-01/web/"));
    element.setAttribute("matrix-set", "other");
    element.setAttribute("layer-style", "night");
    element.setAttribute("format", "image/jpeg");
    element.setAttribute("dimensions", `{"time": 2027}`);
    await settle();
    expect(urls()).toEqual(middle("night/2027/other/").map((url) => url.replace("png", "jpeg")));
  });

  it("changes them without another layer or description, and keeps the old tiles until then", async () => {
    const { element, urls, images } = await setup();
    const layerBefore = element.leaflet;
    for (const image of images()) image.dispatchEvent(new Event("load"));
    element.layerStyle = "night";
    element.format = "image/jpeg";
    await settle();
    expect(element.leaflet).toBe(layerBefore);
    expect(asks).toHaveLength(1);
    const after = middle("night/web/").map((url) => url.replace("png", "jpeg"));
    expect(urls()).toEqual([...middle(), ...after]);
    for (const image of images()) image.dispatchEvent(new Event("load"));
    await settle();
    expect(urls()).toEqual(after);
  });

  it("keeps the layer with the same address, and has another one for another address", async () => {
    const { element } = await setup();
    const { leaflet, url } = element;
    element.url = url;
    await settle();
    expect(element.leaflet).toBe(leaflet);
    element.url = `${url}?other`;
    await settle();
    expect(element.leaflet).not.toBe(leaflet);
  });

  it("changes the dimensions in place too, such as the time", async () => {
    const template = "https://tiles.example/{Time}/{TileMatrix}/{TileRow}/{TileCol}";
    server.describe = () =>
      new Response(capabilities(layer({ template, dimensions: { Time: "2026" } })));
    const { element, urls, images } = await setup();
    const before = element.leaflet;
    expect(urls()).toEqual(MIDDLE.map((tile) => `2026/${tile}`));
    element.dimensions = { Time: 2027 };
    await settle();
    for (const image of images()) image.dispatchEvent(new Event("load"));
    await settle();
    expect(urls()).toEqual(MIDDLE.map((tile) => `2027/${tile}`));
    expect(element.leaflet).toBe(before);
  });

  it("takes an image when the first format is none", async () => {
    server.describe = () =>
      new Response(
        capabilities(layer({ formats: ["application/vnd.mapbox-vector-tile", "image/png"] })),
      );
    const { urls } = await setup();
    expect(urls()).toEqual(middle());
  });

  it("shares a description between layers, and asks again after an error", async () => {
    server.describe = () => new Response("", { status: 503 });
    const { element, pane, errors, urls } = await setup();
    expect(errors).toEqual([expect.stringContaining("503")]);
    expect(urls()).toEqual([]);

    server.describe = () => new Response(capabilities(layer() + layer({ name: "rivers" })));
    asks.length = 0;
    const other = document.createElement("leaflet-wmts-tile-layer");
    if (!(other instanceof WMTSTileLayerElement)) throw new Error("Expected a layer");
    Object.assign(other, { url: element.url, layer: "rivers" });
    pane.append(other);
    element.layer = "rivers";
    await settle();
    await settle();
    expect(asks).toHaveLength(1);
    expect(urls()).toEqual([...middle(), ...middle()]);
  });

  it("has its place in the pane before the server has answered", async () => {
    const { answer } = late();
    const { element, pane, ground, urls } = await setup();
    pane.insertAdjacentHTML(
      "beforeend",
      `<leaflet-tile-layer url="https://above.example/{z}"></leaflet-tile-layer>`,
    );
    expect(ground.querySelectorAll("img.leaflet-tile[src*=tiles]")).toHaveLength(0);
    answer(new Response(capabilities()));
    await settle();
    expect(urls().some((url) => url.startsWith("day/"))).toBe(true);
    const containers = [...ground.querySelectorAll(".leaflet-layer")];
    expect(containers[0]).toBe(leafletOf(element).getContainer());
  });

  it("shows nothing when it is removed before the server has answered", async () => {
    const { answer } = late();
    const { element, urls, errors } = await setup();
    const before = leafletOf(element);
    element.remove();
    answer(new Response("no xml"));
    await settle();
    expect(before.getContainer()).toBeNull();
    expect(urls()).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("does not share it with a layer that has another login", async () => {
    const { element, pane } = await setup();
    const url = `cross-origin="use-credentials" layer="roads" url="${element.url}"`;
    pane.insertAdjacentHTML(
      "beforeend",
      `<leaflet-wmts-tile-layer ${url}></leaflet-wmts-tile-layer>`,
    );
    await settle();
    expect(asks.map(({ init }) => init.credentials)).toEqual([undefined, "include"]);
  });

  it("loads the description with cookies when the images are", async () => {
    await setup(`cross-origin="use-credentials" referrer-policy="no-referrer"`);
    expect(asks[0]?.init).toMatchObject({
      credentials: "include",
      referrerPolicy: "no-referrer",
    });
  });
});

describe("the zooms of a WMTS layer", () => {
  it("are those that the server has tiles of, by their sizes and not by their names", async () => {
    const all = levels([5, 2, 3, 4], { id: (zoom) => `L-${zoom - 2}` });
    server.describe = () => new Response(capabilities(layer(), matrixSet("web", "EPSG:3857", all)));
    const { urls, zoomTo, map } = await setup();
    expect(urls()).toEqual(middle().map((url) => url.replace("web/3", "web/L-1")));
    // The zooms of the map are not limited by them, only by other layers.
    expect([map.getMinZoom(), map.getMaxZoom()]).toEqual([0, Infinity]);
    const other = new TileLayer("https://other.example", { minZoom: 1, maxZoom: 9 }).addTo(map);
    expect([map.getMinZoom(), map.getMaxZoom()]).toEqual([1, 9]);
    other.remove();
    await zoomTo(1);
    expect(urls()).toEqual([]);
    await zoomTo(7);
    expect(urls().every((url) => url.startsWith("day/web/L-3/"))).toBe(true);
    expect(urls()).not.toEqual([]);
  });

  it("can be fewer with min-zoom, max-zoom and max-native-zoom", async () => {
    const { urls, zoomTo } = await setup(`min-zoom="2" max-zoom="5" max-native-zoom="4"`);
    await zoomTo(1);
    expect(urls()).toEqual([]);
    await zoomTo(5);
    expect(urls()[0]).toMatch("day/web/4/");
    await zoomTo(6);
    expect(urls()).toEqual([]);
  });

  it("end at a level that is missing, and have tiles of one size", async () => {
    const all = [...levels([1, 2, 3, 5]), ...levels([4], { size: 512, id: () => "large" })];
    server.describe = () => new Response(capabilities(layer(), matrixSet("web", "EPSG:3857", all)));
    const { urls, zoomTo } = await setup();
    await zoomTo(5);
    expect(urls()[0]).toMatch("day/web/3/");
  });

  it("fit with rounded numbers, however small the pixels are", async () => {
    const all = levels(upTo(20), { corner: "-20037508 20037508" }).map(({ id, scale, ...level }) =>
      Object.assign(level, { id, scale: Number(scale.toPrecision(6)) }),
    );
    server.describe = () => new Response(capabilities(layer(), matrixSet("web", "EPSG:3857", all)));
    const { urls, zoomTo } = await setup();
    await zoomTo(19);
    expect(urls()).toContain("day/web/19/262144/262143.png");
  });

  it("have tiles of the size that the server says", async () => {
    // The first tile of 512 pixels is the world at zoom 1.
    const all = levels(upTo(8).slice(1), { size: 512, id: (zoom) => String(zoom - 1) });
    server.describe = () => new Response(capabilities(layer(), matrixSet("web", "EPSG:3857", all)));
    const { urls, images, zoomTo } = await setup();
    expect(urls()).toEqual(["1/1", "1/2", "2/1", "2/2"].map((tile) => `day/web/2/${tile}.png`));
    expect(images()[0]?.style.width).toBe("512px");
    await zoomTo(0);
    expect(urls()).toEqual([]);
  });

  it("can have a grid that starts at another tile, with rounded numbers", async () => {
    // The eastern half of the world, and the northern.
    const all = levels([2, 3], { corner: `0 ${Math.round(HALF)}` });
    server.describe = () => new Response(capabilities(layer(), matrixSet("web", "EPSG:3857", all)));
    const { urls } = await setup();
    expect(urls()).toEqual(["day/web/3/3/0.png", "day/web/3/4/0.png"]);
  });

  it("can have a grid that starts in the middle of the world", async () => {
    const all = levels([2, 3], { corner: "0 0" });
    server.describe = () => new Response(capabilities(layer(), matrixSet("web", "EPSG:3857", all)));
    expect((await setup()).urls()).toEqual(["day/web/3/0/0.png"]);
  });

  it("are one less on a screen with many pixels with detect-retina", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const all = levels([2, 3, 4]);
    server.describe = () => new Response(capabilities(layer(), matrixSet("web", "EPSG:3857", all)));
    const { urls, images, zoomTo, element, click } = await setup(`detect-retina`);
    await zoomTo(1);
    expect(urls()[0]).toMatch("day/web/2/");
    await zoomTo(3);
    expect(urls()).toContain("day/web/4/7/7.png");
    expect(images()[0]?.style.width).toBe("128px");
    await zoomTo(4);
    expect(urls()[0]).toMatch("day/web/4/");
    expect(images()[0]?.style.width).toBe("128px");
    element.setAttribute("info-format", "application/json");
    element.addEventListener("click", () => {});
    await zoomTo(3);
    await click();
    // 50 pixels left of the middle and 10 above it, in a tile of 128 pixels with an image of 256.
    expect(Object.fromEntries(infoAsks()[0]?.url.searchParams ?? [])).toMatchObject({
      TILEMATRIX: "4",
      TILECOL: "7",
      TILEROW: "7",
      I: "156",
      J: "236",
    });
    vi.stubGlobal("devicePixelRatio", 1);
    element.maxZoom = 20;
    await settle();
    expect(urls()).toEqual(middle());
  });
});

describe("the area of a WMTS layer", () => {
  it("has only the tiles that the server lists, and no others", async () => {
    const limits = limit("2", "0-3", "0-3") + limit("3", "3-3", "0-3") + limit("3", "4-4", "4-7");
    server.describe = () => new Response(capabilities(layer({ links: { web: limits } })));
    const { urls, zoomTo, ground } = await setup();
    expect(urls()).toEqual(["day/web/3/3/3.png", "day/web/3/4/4.png"]);
    // The others are there without an image, so that Leaflet does not wait for them.
    expect(ground.querySelectorAll(".leaflet-tile")).toHaveLength(4);
    expect(ground.querySelectorAll("canvas.leaflet-tile-loaded")).toHaveLength(2);
    await zoomTo(6);
    expect(urls()[0]).toMatch("day/web/3/");
  });

  it("is that which the server says in degrees", async () => {
    server.describe = () =>
      new Response(capabilities(layer({ boxes: ["-20 1, -1 20", "-30 10, -10 20"] })));
    const { urls, element } = await setup();
    expect(urls()).toEqual(["day/web/3/3/3.png"]);
    element.setAttribute("bounds", "-20, 1, -1, 20");
    await settle();
    expect(urls()).toEqual(["day/web/3/4/4.png"]);
  });

  it.each(["170 1, -170 20", "-200 1, -1 20", "1 1, 200 20", "0 0, 0 0", "-20 5, -1 5"])(
    "is the world for a box that goes across its edge, or is empty: %s",
    async (box) => {
      server.describe = () => new Response(capabilities(layer({ boxes: [box] })));
      expect((await setup()).urls()).toEqual(middle());
    },
  );

  it("is not by degrees on a map that does not go around the world", async () => {
    class Round extends EPSG3857 {
      static override wrapLng = undefined;
    }
    server.describe = () => new Response(capabilities(layer({ boxes: ["-20 1, -1 20"] })));
    expect((await setup("", { crs: Round })).urls()).toEqual(middle());
  });
});

describe("the reference system of a WMTS layer", () => {
  it("is that of the map, if the server has it", async () => {
    server.describe = () =>
      new Response(
        capabilities(
          layer({ links: { web: "", north: "", east: "" } }),
          WEB +
            matrixSet("north", "urn:ogc:def:crs:EPSG::4326", degrees("90 -180")) +
            matrixSet("east", "urn:ogc:def:crs:OGC:1.3:CRS84", degrees("-180 90")),
        ),
      );
    const { urls, element } = await setup("", { crs: EPSG4326 });
    expect(urls()).toEqual(["3/7", "3/8", "4/7", "4/8"].map((tile) => `day/north/3/${tile}.png`));
    element.matrixSet = "east";
    await settle();
    expect(urls()[0]).toMatch("day/east/3/");
  });

  it.each(["EPSG:900913", "EPSG:102100"])("can have an older number: %s", async (code) => {
    const sets = matrixSet("web", code, levels(upTo(5)));
    server.describe = () => new Response(capabilities(layer(), sets));
    expect((await setup()).urls()).toEqual(middle());
  });

  it("can be web mercator by its older number in Leaflet", async () => {
    expect((await setup("", { crs: EPSG900913 })).urls()).toEqual(middle());
  });

  it.each([[{ few: "", web: "" }], [{ web: "", few: "" }]])(
    "takes the matrix set with the most zooms of %o",
    async (links) => {
      const sets = WEB + matrixSet("few", "EPSG:3857", levels(upTo(5)));
      server.describe = () => new Response(capabilities(layer({ links }), sets));
      expect((await setup()).urls()).toEqual(middle());
    },
  );

  it("is an error when the server does not have it, which says what it has", async () => {
    server.describe = () =>
      new Response(
        capabilities(
          layer({ links: { north: "", east: "" } }),
          matrixSet("north", "EPSG:4326", degrees("90 -180")) +
            matrixSet("east", "CRS:84", degrees("-180 90")),
        ),
      );
    const { urls, errors } = await setup();
    expect(urls()).toEqual([]);
    expect(errors).toEqual([
      'The layer "roads" has no tiles for a map in EPSG:3857, only in EPSG:4326 (north) and CRS:84 (east)',
    ]);
  });

  it("is an error when the levels are nearly the zooms of the map", async () => {
    const sets = matrixSet("web", "EPSG:4326", degrees("90 -180", 0.995));
    server.describe = () => new Response(capabilities(layer(), sets));
    const { errors, urls } = await setup("", { crs: EPSG4326 });
    expect(errors).toEqual([expect.stringContaining("do not fit")]);
    expect(urls()).toEqual([]);
  });

  it("is an error when the levels are others than the zooms of the map", async () => {
    server.describe = () =>
      new Response(
        capabilities(
          layer({ links: { north: "" } }),
          matrixSet("north", "EPSG:4326", degrees("90 -180", 0.8).slice(0, 2)),
        ),
      );
    const { errors } = await setup("", { crs: EPSG4326 });
    expect(errors).toEqual([
      expect.stringMatching(
        /^The tiles of "roads" do not fit .*"north".*0\.5625, 0\.28125.*-180, 90/,
      ),
    ]);
  });

  it("leaves out matrix sets in a system that is not known", async () => {
    server.describe = () =>
      new Response(
        capabilities(
          layer({ links: { odd: "", web: "" } }),
          matrixSet("odd", "urn:ogc:def:crs:MARS::1", levels(upTo(5))) + WEB,
        ),
      );
    const { urls, element, errors } = await setup();
    expect(urls()).toEqual(middle());
    element.matrixSet = "odd";
    await settle();
    expect(errors).toEqual([expect.stringContaining("MARS")]);
  });
});

describe("a WMTS layer that cannot be shown", () => {
  const failing: readonly (readonly [
    string,
    string,
    () => Response | Promise<Response>,
    string,
  ])[] = [
    [
      "there is no such layer",
      `layer="lakes"`,
      () => new Response(capabilities()),
      'no layer "lakes", only "roads"',
    ],
    [
      "there is no such style",
      `layer-style="dark"`,
      () => new Response(capabilities()),
      'no style "dark"',
    ],
    [
      "there is no such matrix set",
      `matrix-set="x"`,
      () => new Response(capabilities()),
      'no tile matrix set "x", only "web"',
    ],
    [
      "the matrix set is one of other layers",
      `matrix-set="other"`,
      () =>
        new Response(capabilities(layer(), WEB + matrixSet("other", "EPSG:3857", levels([1, 2])))),
      'The layer "roads" has no tile matrix set "other", only "web"',
    ],
    [
      "it has no images",
      "",
      () => new Response(capabilities(layer({ formats: ["application/x-protobuf"] }))),
      "only application/x-protobuf",
    ],
    [
      "the server cannot be reached",
      "",
      () => Promise.reject(new TypeError("Failed to fetch")),
      "Failed to fetch",
    ],
    [
      "the server answers with something else",
      "",
      () => new Response("<html><body>Hi</body></html>"),
      "html",
    ],
    [
      "the server has an error",
      "",
      () =>
        new Response(
          `<ExceptionReport xmlns="http://www.opengis.net/ows/1.1"><Exception exceptionCode="NoApplicableCode"><ExceptionText>Out of order</ExceptionText></Exception></ExceptionReport>`,
        ),
      "Out of order",
    ],
    [
      "the error of the server has no text",
      "",
      () =>
        new Response(
          `<ExceptionReport xmlns="http://www.opengis.net/ows/1.1"><Exception exceptionCode="NoApplicableCode"/></ExceptionReport>`,
        ),
      "NoApplicableCode",
    ],
  ];

  for (const [when, attributes, describeServer, message] of failing) {
    it(`says why when ${when}`, async () => {
      server.describe = describeServer;
      const { errors, urls } = await setup(attributes);
      expect(errors).toEqual([expect.stringContaining(message)]);
      expect(urls()).toEqual([]);
    });
  }

  it("does not list all layers of a large server", async () => {
    const many = upTo(1000).map((index) => layer({ name: `layer-${index}` }));
    server.describe = () => new Response(capabilities(many.join("")));
    const { errors } = await setup();
    expect(errors).toEqual([expect.stringMatching(/no layer "roads".*1000 others/)]);
    expect(errors[0]?.length).toBeLessThan(200);
  });

  it("tells a listener for errors in place of the console, and can be corrected", async () => {
    const { element, errors, urls } = await setup();
    const heard = vi.fn<(event: unknown) => void>();
    leafletOf(element).on("error" as never, heard as never);
    element.layerStyle = "dark";
    element.format = "image/jpeg";
    await settle();
    expect(errors).toEqual([]);
    expect(heard).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ error: expect.any(Error) }),
    );
    element.format = undefined;
    expect(urls()).toEqual([]);
    element.layerStyle = "night";
    await settle();
    expect(urls()).toEqual(middle("night/web/"));
  });
});

describe("a WMTS layer with a listener for clicks", () => {
  const road = { type: "Feature", id: "roads.1", geometry: null, properties: { name: "A1" } };
  const found = () => Response.json({ type: "FeatureCollection", features: [road] });
  const FEATURE: LayerFeature = {
    layer: "roads",
    id: "roads.1",
    properties: { name: "A1" },
    source: road,
  };
  const answering = (options: Parameters<typeof layer>[0] = {}) => {
    server.describe = () =>
      new Response(
        capabilities(layer({ infoFormats: ["text/html", "application/json"], ...options })),
      );
    server.info = found;
  };

  it("asks the server with parameters, and has the features as the hit", async () => {
    answering();
    const page = await setup(`params='{"key": "secret"}'`);
    const log = listen(page);
    await page.click();
    expect(log).toEqual([[FEATURE]]);
    const [{ url } = { url: new URL("none:") }] = infoAsks();
    expect(url.origin).toBe("https://kvp.example");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      SERVICE: "WMTS",
      REQUEST: "GetFeatureInfo",
      VERSION: "1.0.0",
      LAYER: "roads",
      STYLE: "day",
      FORMAT: "image/png",
      TILEMATRIXSET: "web",
      TILEMATRIX: "3",
      TILEROW: "3",
      TILECOL: "3",
      I: "206",
      J: "246",
      INFOFORMAT: "application/json",
      key: "secret",
    });
  });

  it("asks with the template that the server has for the format", async () => {
    answering({
      infoFormats: [],
      more: `<ResourceURL format="application/json" resourceType="FeatureInfo" template="https://tiles.example/info/{TileMatrix}/{TileRow}/{TileCol}/{I}/{J}"/>`,
    });
    const page = await setup();
    const log = listen(page);
    await page.click();
    expect(log).toEqual([[FEATURE]]);
    expect(infoAsks()[0]?.url.href).toBe("https://tiles.example/info/3/3/3/206/246");
  });

  it("leaves the click to others at once when the server cannot answer", async () => {
    const page = await setup();
    const log = listen(page);
    const clicked = page.click();
    expect(log).toEqual(["map"]);
    await clicked;
    expect(infoAsks()).toEqual([]);
    expect(await page.element.featuresAt([0, 0])).toEqual([]);
  });

  it("leaves it to others where the layer has no tile, and where there is nothing", async () => {
    answering({ links: { web: limit("3", "4-4", "4-4") } });
    const page = await setup();
    const log = listen(page);
    await page.click();
    expect(log).toEqual(["map"]);
    expect(infoAsks()).toEqual([]);
    server.info = () => Response.json({ type: "FeatureCollection", features: [] });
    await page.click({ clientX: 150, clientY: 60 });
    expect(infoAsks()).toHaveLength(1);
    expect(log).toEqual(["map", "map"]);
  });

  it("asks in another format with info-format, also in one that the server does not list", async () => {
    answering();
    const page = await setup(`info-format="application/geo+json"`);
    listen(page);
    await page.click();
    expect(infoAsks()[0]?.url.searchParams.get("INFOFORMAT")).toBe("application/geo+json");
  });

  it("knows JSON of features from other JSON", async () => {
    const wanted = "application/geo+JSON; subtype=x";
    answering({ infoFormats: ["application/ld+json", wanted, "application/json"] });
    const page = await setup();
    listen(page);
    await page.click();
    expect(infoAsks()[0]?.url.searchParams.get("INFOFORMAT")).toBe(wanted);
  });

  it("takes GML for a readInfo when there is no JSON, or else the first format", async () => {
    answering({ infoFormats: ["text/html", "application/gml+xml; version=3.1"] });
    server.info = () => new Response("<a/>", { headers: { "content-type": "text/xml" } });
    const page = await setup();
    const log = listen(page);
    page.element.readInfo = (text, type) => [{ properties: { text, type }, source: text }];
    await page.click();
    const properties = { text: "<a/>", type: "text/xml" };
    expect(log).toEqual([[{ layer: "roads", properties, source: "<a/>" }]]);
    expect(infoAsks()[0]?.url.searchParams.get("INFOFORMAT")).toBe(
      "application/gml+xml; version=3.1",
    );

    page.element.readInfo = undefined as never;
    await settle();
    await page.click();
    expect(infoAsks()[1]?.url.searchParams.get("INFOFORMAT")).toBe("text/html");
    expect(page.errors).toEqual([
      expect.stringMatching(/WMTS server answers in text\/xml.*readInfo/),
    ]);
  });

  it("says what the server says that went wrong", async () => {
    answering();
    const page = await setup();
    listen(page);
    server.info = () => report("<ows:ExceptionText>Not in the tile</ows:ExceptionText>");
    await page.click();
    server.info = () => report("Layer &quot;x&quot; unknown");
    await page.click();
    server.info = () => report("");
    await page.click();
    server.info = () => new Response("Gone", { status: 410 });
    await page.click();
    expect(page.errors).toEqual([
      "Error: The WMTS server has an error: Not in the tile",
      'Error: The WMTS server has an error: Layer "x" unknown',
      expect.stringContaining("InvalidParameterValue"),
      "Error: The WMTS server answers with HTTP status 410",
    ]);
  });

  it("can ask without a click, and stop", async () => {
    answering();
    const { element } = await setup(`cross-origin="use-credentials"`);
    expect(await element.featuresAt([0, 0])).toEqual([FEATURE]);
    const { signal } = new AbortController();
    await element.featuresAt([0, 0], { signal });
    expect(infoAsks()[1]?.init).toMatchObject({ signal, credentials: "include" });
    element.remove();
    expect(await element.featuresAt([0, 0])).toEqual([]);
  });

  it("asks a WMS when the images are of a server that cannot answer", async () => {
    answering({ infoFormats: [] });
    const page = await setup(
      `wms-url="https://wms.example/ows?map=1" query-layers="roads,rails" feature-count="3"`,
    );
    const log = listen(page);
    await page.click();
    expect(log).toEqual([[FEATURE]]);
    const [{ url } = { url: new URL("none:") }] = infoAsks();
    expect(url.origin + url.pathname).toBe("https://wms.example/ows");
    const { bbox = "", ...parameters } = parametersOf(url);
    expect(parameters).toEqual({
      map: "1",
      service: "WMS",
      version: "1.1.1",
      request: "GetFeatureInfo",
      layers: "roads,rails",
      query_layers: "roads,rails",
      // The default style of each.
      styles: ",",
      format: "image/png",
      srs: "EPSG:3857",
      width: "256",
      height: "256",
      x: "206",
      y: "246",
      info_format: "application/json",
      feature_count: "3",
    });
    const box = bbox.split(",").map(Number);
    for (const [index, side] of [-HALF / 4, 0, 0, HALF / 4].entries()) {
      expect(box[index]).toBeCloseTo(side, 3);
    }
  });

  it("asks the WMS for the layer itself by default, with an address on this server", async () => {
    answering();
    const page = await setup(`wms-url="/ows" info-format="text/xml"`);
    listen(page);
    server.info = () =>
      new Response(
        "<ServiceExceptionReport><ServiceException>No</ServiceException></ServiceExceptionReport>",
      );
    await page.click();
    expect(infoAsks()[0]?.url.pathname).toBe("/ows");
    expect(parametersOf(infoAsks()[0]?.url)).toMatchObject({
      layers: "roads",
      query_layers: "roads",
      info_format: "text/xml",
      feature_count: "10",
    });
    expect(page.errors).toEqual(["Error: The WMS server has an error: No"]);
  });

  it("does not ask the WMS where the layer shows nothing", async () => {
    answering({ links: { web: limit("3", "4-4", "4-4") } });
    const page = await setup(`wms-url="https://wms.example/ows"`);
    const log = listen(page);
    await page.click();
    expect(log).toEqual(["map"]);
    expect(infoAsks()).toEqual([]);
  });

  it("loads images that can be read with drawn-within, which are only those of the server", async () => {
    answering({ links: { web: limit("3", "4-4", "4-4") } });
    const { images } = await setup(`drawn-within="4"`);
    expect(images().map(({ crossOrigin }) => crossOrigin)).toEqual([""]);
  });
});
