// @vitest-environment jsdom
import type * as Cesium from "cesium";
import {
  GeographicTilingScheme,
  Math as CesiumMath,
  type Rectangle,
  TrustedServers,
  WebMercatorTilingScheme,
} from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { LayerFeature, LayerHitEvent, TileLayerElement } from "../src/index.js";
import { ServerTileLayerElement } from "../src/index.js";
import type { CesiumElements } from "../src/react.js";
import { defineWMTSElement, WMTSTileLayerElement } from "../src/wmts.js";
import { click } from "./events.js";
import { widgets } from "./fake-widget.js";
import { settle, show } from "./helpers.js";
import { load, parametersOf, useImages } from "./images.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
});

const HALF = 20037508.342789244;

interface Grid {
  readonly crs?: string;
  readonly corner?: string;
  /** The scale of its first level. */
  readonly scale?: number;
  readonly levels?: number;
  readonly size?: readonly [width: number, height: number];
}

const MERCATOR = 559082264.0287178;
const IN_DEGREES: Grid = { crs: "4326", corner: "90 -180", scale: 279541132.0143589 };
const GRIDS: Readonly<Record<string, Grid>> = {
  web: {},
  degrees: IN_DEGREES,
  large: { size: [512, 512], levels: 12 },
  wide: { size: [512, 256] },
  rd: { crs: "28992" },
};

const gridOf = (id: string, grid: Grid): string => {
  const { crs = "3857", corner = `${-HALF} ${HALF}`, scale = MERCATOR, levels = 10 } = grid;
  const [width, height] = grid.size ?? [256, 256];
  const matrices = Array.from(
    { length: levels },
    (_, level) => `<TileMatrix><ows:Identifier>${level}</ows:Identifier>
      <ScaleDenominator>${scale / 2 ** level}</ScaleDenominator><TopLeftCorner>${corner}</TopLeftCorner>
      <TileWidth>${width}</TileWidth><TileHeight>${height}</TileHeight>
      <MatrixWidth>4096</MatrixWidth><MatrixHeight>4096</MatrixHeight></TileMatrix>`,
  );
  return `<TileMatrixSet><ows:Identifier>${id}</ows:Identifier><ows:SupportedCRS>urn:ogc:def:crs:EPSG::${crs}</ows:SupportedCRS>${matrices.join("")}</TileMatrixSet>`;
};

interface Description {
  readonly sets?: readonly string[];
  /** Where the layer is, in degrees. */
  readonly box?: string;
  readonly infoFormats?: readonly string[];
  readonly limits?: string;
}

/** The description of a server with the layer `roads`. */
const describeServer = ({
  sets = ["web"],
  box,
  infoFormats = ["application/json"],
  limits = "",
}: Description = {}): string => {
  const [lower, upper] = box?.split(", ") ?? [];
  return `<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1"
    xmlns:xlink="http://www.w3.org/1999/xlink" version="1.0.0">
    <ows:OperationsMetadata><ows:Operation name="GetFeatureInfo"><ows:DCP><ows:HTTP><ows:Get xlink:href="https://kvp.example/wmts?"/></ows:HTTP></ows:DCP></ows:Operation></ows:OperationsMetadata>
    <Contents><Layer>${box ? `<ows:WGS84BoundingBox><ows:LowerCorner>${lower}</ows:LowerCorner><ows:UpperCorner>${upper}</ows:UpperCorner></ows:WGS84BoundingBox>` : ""}
    <ows:Identifier>roads</ows:Identifier>
    <Style isDefault="true"><ows:Identifier>day</ows:Identifier></Style><Style><ows:Identifier>night</ows:Identifier></Style>
    <Format>image/png</Format><Format>image/jpeg</Format>
    ${infoFormats.map((format) => `<InfoFormat>${format}</InfoFormat>`).join("")}
    <Dimension><ows:Identifier>Time</ows:Identifier><Default>2024</Default><Value>2024</Value><Value>2023</Value></Dimension>
    ${sets.map((set) => `<TileMatrixSetLink><TileMatrixSet>${set}</TileMatrixSet>${limits && `<TileMatrixSetLimits>${limits}</TileMatrixSetLimits>`}</TileMatrixSetLink>`).join("")}
    ${["png", "jpeg"].map((type) => `<ResourceURL format="image/${type}" resourceType="tile" template="https://tiles.example/{Style}/{Time}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.${type}"/>`).join("")}
    </Layer>${Object.entries(GRIDS)
      .map(([id, grid]) => gridOf(id, grid))
      .join("")}</Contents></Capabilities>`;
};

const FEATURE = { type: "Feature", id: 1, properties: { name: "A1" } };
const request = vi.fn<typeof fetch>();
let description = describeServer();
let features: readonly unknown[] = [FEATURE];

const isQuestion = (url: string): boolean => /getfeatureinfo/i.test(url);
/** The requests for what is at a place, and the others. */
const questions = () => request.mock.calls.map(([url]) => String(url)).filter(isQuestion);
const descriptions = () =>
  request.mock.calls.map(([url]) => String(url)).filter((url) => !isQuestion(url));

let count = 0;
beforeEach(() => {
  count += 1;
  widgets.length = 0;
  description = describeServer();
  features = [FEATURE];
  request.mockReset();
  request.mockImplementation(async (url) =>
    isQuestion(String(url))
      ? Response.json({ type: "FeatureCollection", features })
      : new Response(description),
  );
  vi.stubGlobal("fetch", request);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

defineWMTSElement();

/** Another server for each test, since a description is shared. */
const serverUrl = () => `https://wmts.example/${count}/WMTSCapabilities.xml`;
const tag = (more = "", url = serverUrl()) =>
  `<cesium-wmts-tile-layer url="${url}" layer="roads" ${more}></cesium-wmts-tile-layer>`;

/** A map that looks at 46.8, 8.2 with a WMTS layer, before the server has answered. */
function start(html = tag()) {
  const shown = show(`<cesium-map>${html}</cesium-map>`);
  shown.widget.lookAt(46.8, 8.2);
  const found = document.querySelector("cesium-wmts-tile-layer");
  if (!(found instanceof WMTSTileLayerElement)) throw new Error("Expected a WMTS layer");
  const element: WMTSTileLayerElement = found;
  return { ...shown, element, canvas: shown.widget.canvas };
}

/** The same after the answer. */
async function one(more = "", described: Description = {}) {
  description = describeServer(described);
  count += 1;
  const shown = start(tag(more));
  await vi.waitFor(() => {
    if (!shown.element.cesium?.ready) throw new Error("The layer is not ready");
  });
  return shown;
}

const degrees = ({ west, south, east, north }: Rectangle) =>
  [west, south, east, north].map((angle) => Math.round(CesiumMath.toDegrees(angle) * 1e5) / 1e5);

describe("<cesium-wmts-tile-layer>", () => {
  it("is defined on its own, since what reads the description is large", async () => {
    const define = vi.fn<CustomElementRegistry["define"]>();
    defineWMTSElement({ define, get: () => undefined });
    expect(define.mock.calls).toEqual([["cesium-wmts-tile-layer", WMTSTileLayerElement]]);
    await import("../src/define-wmts.js");
    expect(customElements.get("cesium-wmts-tile-layer")).toBe(WMTSTileLayerElement);
  });

  it("has the types of its hit, its base and its tag in React", () => {
    expect(WMTSTileLayerElement.prototype).toBeInstanceOf(ServerTileLayerElement);
    expectTypeOf<WMTSTileLayerElement<string>>().toExtend<TileLayerElement<string>>();
    expectTypeOf<CesiumElements["cesium-wmts-tile-layer"]["dimensions"]>().toEqualTypeOf<
      Readonly<Record<string, string | number | boolean>> | undefined
    >();
  });

  it("shows the tiles that fit to the globe, as the server describes them", async () => {
    const { urls } = useImages();
    const { element } = await one(`attribution="Roads"`);
    const provider = element.cesium?.imageryProvider;
    expect(descriptions()).toEqual([serverUrl()]);
    expect(provider).toMatchObject({ tileWidth: 256, tileHeight: 256, maximumLevel: 9 });
    expect(provider?.tilingScheme).toBeInstanceOf(WebMercatorTilingScheme);
    expect(provider?.credit.html).toBe("Roads");
    expect(await load(element.cesium, [4, 2, 3])).toBe("image");
    expect(urls).toEqual(["https://tiles.example/day/2024/web/3/2/4.png"]);
  });

  it("can show those of degrees too, with the grid that has the most zooms", async () => {
    const { urls } = useImages();
    const { element } = await one("", { sets: ["rd", "degrees"] });
    expect(element.cesium?.imageryProvider.tilingScheme).toBeInstanceOf(GeographicTilingScheme);
    await load(element.cesium, [5, 2, 2]);
    const other = await one(`matrix-set="web"`, { sets: ["web", "degrees"] });
    await load(other.element.cesium, [5, 2, 3]);
    expect(urls).toEqual([
      "https://tiles.example/day/2024/degrees/2/2/5.png",
      "https://tiles.example/day/2024/web/3/2/5.png",
    ]);
  });

  it("has larger tiles one level before, where CesiumJS has as many", async () => {
    const { urls } = useImages();
    const { element } = await one("", { sets: ["large"] });
    expect(element.cesium?.imageryProvider).toMatchObject({ tileWidth: 512, maximumLevel: 10 });
    await load(element.cesium, [4, 2, 3]);
    expect(urls).toEqual(["https://tiles.example/day/2024/large/4/2/4.png"]);
    await element.featuresAt({ lat: 46.8, lng: 8.2 });
    expect(parametersOf(questions()[0])).toMatchObject({ TILEMATRIX: "9", TILECOL: "133" });
  });

  it("needs a url and a layer", async () => {
    const { element } = start(tag().replace(`layer="roads"`, ""));
    expect(element.cesium).toBeUndefined();
    element.layer = "roads";
    expect(element.cesium).toBeDefined();
  });

  it("takes the style, the format, the dimensions and parameters that are asked for", async () => {
    const { urls } = useImages();
    const { element } = await one(
      `layer-style="night" format="image/jpeg" dimensions='{"Time": 2023}' params='{"key": "abc"}'`,
    );
    expect(descriptions()).toEqual([`${serverUrl()}?key=abc`]);
    await load(element.cesium, [4, 2, 3]);
    expect(urls[0]).toBe("https://tiles.example/night/2023/web/3/2/4.jpeg?key=abc");
    element.dimensions = { Time: 2024 };
    await vi.waitFor(async () => {
      await load(element.cesium, [4, 2, 3]);
      expect(urls.at(-1)).toMatch("/night/2024/");
    });
    // The description is that of before.
    expect(descriptions()).toHaveLength(1);
  });

  it("has no image where the server has no tile, and from further away than min-zoom", async () => {
    const { urls } = useImages();
    const limits = [3, 4]
      .map(
        (level) =>
          `<TileMatrixLimits><TileMatrix>${level}</TileMatrix><MinTileRow>2</MinTileRow><MaxTileRow>5</MaxTileRow><MinTileCol>4</MinTileCol><MaxTileCol>9</MaxTileCol></TileMatrixLimits>`,
      )
      .join("");
    const { element } = await one(`min-zoom="4" max-zoom="8"`, { limits });
    expect(element.cesium?.imageryProvider.maximumLevel).toBe(4);
    expect(await load(element.cesium, [1, 1, 1])).toBe("empty");
    expect(await load(element.cesium, [4, 2, 3])).toBe("empty");
    expect(await load(element.cesium, [1, 2, 4])).toBe("empty");
    expect(urls).toEqual([]);
    expect(await load(element.cesium, [4, 2, 4])).toBe("image");
  });
});

describe("the area of a WMTS layer", () => {
  it("is that which the server says, or the one of bounds", async () => {
    const box = "5 45, 11 48";
    const { element } = await one("", { box });
    expect(degrees(element.cesium!.imageryProvider.rectangle)).toEqual([5, 45, 11, 48]);
    expect(element.cesium?.isBaseLayer()).toBe(false);
    const own = await one(`bounds="46, 6, 47, 7"`, { box });
    expect(degrees(own.element.cesium!.imageryProvider.rectangle)).toEqual([6, 46, 7, 47]);
  });

  it("is stretched to the poles only when it is the world", async () => {
    const { element } = await one("", { box: "-180 -85.0511, 180 85.0511" });
    expect(element.cesium?.isBaseLayer()).toBe(true);
    const all = await one();
    expect(all.element.cesium?.isBaseLayer()).toBe(true);
  });
});

describe("a WMTS layer before the server has answered", () => {
  it("has its place among the others, and is drawn when there is an answer", async () => {
    const { widget, element } = start(
      `${tag()}<cesium-tile-layer id="above" url="above"></cesium-tile-layer>`,
    );
    const layer = element.cesium;
    expect(widget.scene.imageryLayers.indexOf(layer!)).toBe(0);
    expect(layer?.ready).toBe(false);
    expect(await element.featuresAt({ lat: 46.8, lng: 8.2 })).toEqual([]);
    widget.scene.requestRender.mockClear();
    await vi.waitFor(() => expect(layer?.ready).toBe(true));
    expect(widget.scene.requestRender).toHaveBeenCalled();
    expect(element.cesium).toBe(layer);
  });

  it("can be removed", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { map, widget, element } = start();
    element.remove();
    await settle();
    await settle();
    expect(widget.scene.imageryLayers.length).toBe(0);
    map.remove();
    expect(error).not.toHaveBeenCalled();
  });

  it("has no error any more once it is removed", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    description = describeServer({ sets: ["rd"] });
    start().element.remove();
    await settle();
    await settle();
    expect(descriptions()).toHaveLength(1);
    expect(error).not.toHaveBeenCalled();
  });
});

describe("a WMTS layer that cannot be shown", () => {
  it.each([
    [
      "the tiles are in another system",
      { sets: ["rd"] },
      'The layer "roads" has no tiles for a map in EPSG:4326 or EPSG:3857, only in EPSG:28992 (rd)',
    ],
    [
      "the tiles are no squares",
      { sets: ["wide"] },
      'CesiumJS cannot show the tiles of "roads", which have 512 x 256 pixels',
    ],
  ])("says why when %s", async (_, described, message) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    description = describeServer(described);
    start();
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith(new Error(message)));
  });

  it("tells a listener for errors in place of the console", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { element } = start(tag("", "https://"));
    const listener = vi.fn<(error: unknown) => void>();
    element.cesium?.errorEvent.addEventListener(listener);
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith(expect.any(Error)));
    expect(error).not.toHaveBeenCalled();
  });
});

describe("a WMTS layer with a listener for clicks", () => {
  it("asks the server about the tile that is shown, and has the features as the hit", async () => {
    const { element, canvas } = await one();
    const hits: unknown[] = [];
    element.addEventListener("click", (event) => {
      expectTypeOf(event).toEqualTypeOf<LayerHitEvent<readonly LayerFeature[]>>();
      hits.push(event.hit);
    });
    click(canvas);
    await settle();
    await settle();
    expect(hits).toEqual([
      [{ layer: "roads", id: 1, properties: { name: "A1" }, source: FEATURE }],
    ]);
    expect(parametersOf(questions()[0])).toMatchObject({
      REQUEST: "GetFeatureInfo",
      LAYER: "roads",
      STYLE: "day",
      TILEMATRIX: "9",
      TILECOL: "267",
      INFOFORMAT: "application/json",
      I: "169",
    });
  });

  it("does not ask a server that cannot answer, but a WMS with the same layer", async () => {
    const { element } = await one("", { infoFormats: [] });
    const place = { lat: 46.8, lng: 8.2 };
    expect(await element.featuresAt(place)).toEqual([]);
    expect(questions()).toEqual([]);
    const layer = element.cesium;
    element.wmsUrl = "/ows";
    expect(await element.featuresAt(place)).toHaveLength(1);
    expect(questions()[0]).toMatch(`${location.origin}/ows?`);
    const { BBOX, ...asked } = parametersOf(questions()[0]);
    expect(asked).toMatchObject({
      SERVICE: "WMS",
      LAYERS: "roads",
      QUERY_LAYERS: "roads",
      SRS: "EPSG:3857",
      WIDTH: "256",
      X: "169",
    });
    expect(Number(BBOX?.split(",")[0])).toBeCloseTo(-HALF + (267 * 2 * HALF) / 512, 3);
    element.queryLayers = "a,b";
    await element.featuresAt(place);
    expect(parametersOf(questions()[1])).toMatchObject({ LAYERS: "a,b", QUERY_LAYERS: "a,b" });
    expect(element.cesium).toBe(layer);
  });

  it("sends the cookies of a trusted server, also for the description", async () => {
    TrustedServers.add("wmts.example", 443);
    const { element } = await one();
    const stop = new AbortController();
    await element.featuresAt({ lat: 46.8, lng: 8.2 }, { signal: stop.signal });
    TrustedServers.remove("wmts.example", 443);
    expect(request.mock.calls.map(([, init]) => init)).toEqual([
      { credentials: "include" },
      { credentials: "include", signal: stop.signal },
    ]);
  });
});

describe("readGml", () => {
  it("is in a module of its own", async () => {
    const { readGml } = await import("../src/gml.js");
    expect(readGml).toBe((await import("@mapez/wms-client/gml")).readGml);
  });
});
