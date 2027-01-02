// @vitest-environment jsdom
import { DEGREES, type LayerFeature, WEB_MERCATOR } from "@mapez/client-core";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  askWMTS,
  chooseTiles,
  loadCapabilities,
  type WMTSOptions,
  type WMTSTiles,
} from "../src/index.js";

const HALF = 20037508.342789244;

interface Description {
  readonly formats?: readonly string[];
  readonly infoFormats?: readonly string[];
  readonly limits?: string;
  readonly box?: string;
  readonly more?: string;
  readonly sets?: readonly string[];
}

const set = (
  id: string,
  crs: string,
  scale = 559082264.0287178,
  corner = `${-HALF} ${HALF}`,
): string =>
  `<TileMatrixSet><ows:Identifier>${id}</ows:Identifier><ows:SupportedCRS>urn:ogc:def:crs:EPSG::${crs}</ows:SupportedCRS>${[
    0, 1, 2, 3,
  ]
    .map(
      (zoom) => `<TileMatrix><ows:Identifier>L${zoom}</ows:Identifier>
      <ScaleDenominator>${scale / 2 ** zoom}</ScaleDenominator><TopLeftCorner>${corner}</TopLeftCorner>
      <TileWidth>256</TileWidth><TileHeight>256</TileHeight>
      <MatrixWidth>${2 ** zoom}</MatrixWidth><MatrixHeight>${2 ** zoom}</MatrixHeight></TileMatrix>`,
    )
    .join("")}</TileMatrixSet>`;

const describeLayer = ({
  formats = ["text/mvt", "image/png", "image/jpeg"],
  infoFormats = ["text/html", "application/gml+xml", "application/json"],
  limits = "",
  box = "",
  more = "",
  sets = ["web"],
}: Description = {}): string => `<Capabilities xmlns="http://www.opengis.net/wmts/1.0"
  xmlns:ows="http://www.opengis.net/ows/1.1" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.0.0">
  <ows:OperationsMetadata><ows:Operation name="GetTile"><ows:DCP><ows:HTTP><ows:Get xlink:href="https://kvp.example/wmts?"/></ows:HTTP></ows:DCP></ows:Operation>
  <ows:Operation name="GetFeatureInfo"><ows:DCP><ows:HTTP><ows:Get xlink:href="https://kvp.example/wmts?"/></ows:HTTP></ows:DCP></ows:Operation></ows:OperationsMetadata>
  <Contents><Layer>${box}<ows:Identifier>roads</ows:Identifier>
    <Style isDefault="true"><ows:Identifier>day</ows:Identifier></Style>
    <Style><ows:Identifier>night</ows:Identifier></Style>
    ${formats.map((format) => `<Format>${format}</Format>`).join("")}
    ${infoFormats.map((format) => `<InfoFormat>${format}</InfoFormat>`).join("")}
    <Dimension><ows:Identifier>Year</ows:Identifier><Default>2024</Default><Value>2024</Value><Value>2023</Value></Dimension>
    ${sets.map((id) => `<TileMatrixSetLink><TileMatrixSet>${id}</TileMatrixSet>${limits}</TileMatrixSetLink>`).join("")}${more}</Layer>
  ${set("web", "3857")}${set("rd", "28992")}${set("half", "3857", 4e8)}${set("degrees", "4326", 279541132.0143589, "90 -180")}</Contents></Capabilities>`;

const request = vi.fn<typeof fetch>();
const FEATURE = { type: "Feature", id: 1, properties: { name: "A1" } };
let description = describeLayer();

beforeEach(() => {
  description = describeLayer();
  request.mockReset();
  request.mockImplementation(async (url) =>
    /getfeatureinfo|\/info\//i.test(String(url))
      ? Response.json({ type: "FeatureCollection", features: [FEATURE] })
      : new Response(description),
  );
  vi.stubGlobal("fetch", request);
});
afterEach(() => vi.unstubAllGlobals());

const readInfo = (): readonly LayerFeature[] => [];
const box = (lower: string, upper: string): string =>
  `<ows:WGS84BoundingBox><ows:LowerCorner>${lower}</ows:LowerCorner><ows:UpperCorner>${upper}</ows:UpperCorner></ows:WGS84BoundingBox>`;

let count = 0;
/** The tiles of a server of its own. */
async function tilesOf(
  what: Description = {},
  options: Partial<WMTSOptions> = {},
  map = WEB_MERCATOR,
): Promise<WMTSTiles> {
  description = describeLayer(what);
  count += 1;
  const capabilities = await loadCapabilities(`https://server${count}.example/wmts`);
  return chooseTiles(capabilities, map, { layer: "roads", ...options });
}

const parametersOf = (url: string | undefined): Record<string, string> =>
  Object.fromEntries(
    [...new URL(url ?? "none:").searchParams].map(([name, value]) => [name.toLowerCase(), value]),
  );
const lastUrl = (): string => String(request.mock.lastCall?.[0]);

describe("loadCapabilities", () => {
  it("takes the address of the server or of the description", async () => {
    await loadCapabilities("https://a.example/wmts?map=1", { params: { key: "k" } });
    expect(parametersOf(lastUrl())).toMatchObject({
      map: "1",
      key: "k",
      request: "GetCapabilities",
    });
    await loadCapabilities("/1.0.0/WMTSCapabilities.xml", { params: { key: "k" } });
    expect(lastUrl()).toBe(`${location.origin}/1.0.0/WMTSCapabilities.xml?key=k`);
    await loadCapabilities("https://a.example/wmts?Request=GetCapabilities");
    expect(lastUrl()).toBe("https://a.example/wmts?Request=GetCapabilities");
  });

  it("loads it once for the same address, unless it goes wrong", async () => {
    const url = "https://shared.example/wmts";
    const first = loadCapabilities(url);
    expect(loadCapabilities(url)).toBe(first);
    expect(loadCapabilities(url, { init: { credentials: "include" } })).not.toBe(first);
    expect(request.mock.lastCall?.[1]).toEqual({ credentials: "include" });
    await first;
    request.mockImplementationOnce(async () => new Response("", { status: 503 }));
    const other = "https://busy.example/wmts";
    await expect(loadCapabilities(other)).rejects.toThrow(
      /^The WMTS server cannot be used: .*503.*busy\.example/,
    );
    expect(await loadCapabilities(other)).toBeDefined();
  });

  it("says what the server says that went wrong", async () => {
    description = `<ows:ExceptionReport xmlns:ows="http://www.opengis.net/ows/1.1" version="1.1.0"><ows:Exception exceptionCode="NoKey"><ows:ExceptionText>Key missing</ows:ExceptionText></ows:Exception></ows:ExceptionReport>`;
    await expect(loadCapabilities("https://key.example/wmts")).rejects.toThrow("Key missing");
  });
});

describe("chooseTiles", () => {
  it("has the tiles of a layer that fit to a map, with what the server has first", async () => {
    const tiles = await tilesOf();
    expect(tiles).toMatchObject({
      layer: "roads",
      minZoom: 0,
      maxZoom: 3,
      tileSize: [256, 256],
      infoFormats: ["text/html", "application/gml+xml", "application/json"],
      bounds: undefined,
    });
    expect(parametersOf(tiles.urlOf({ x: 4, y: 2, z: 3 }))).toMatchObject({
      layer: "roads",
      style: "day",
      format: "image/png",
      tilematrixset: "web",
      tilematrix: "L3",
      tilecol: "4",
      tilerow: "2",
    });
    expect(tiles.urlOf({ x: 8, y: 2, z: 3 })).toBeUndefined();
    expect(tiles.urlOf({ x: 0, y: 0, z: 4 })).toBeUndefined();
  });

  it("has others if they are asked for", async () => {
    const tiles = await tilesOf(
      { sets: ["rd", "half", "web"] },
      {
        style: "night",
        format: "image/jpeg",
        matrixSet: "web",
        dimensions: { Year: 2023 },
        params: { key: "k" },
      },
    );
    expect(parametersOf(tiles.urlOf({ x: 0, y: 0, z: 0 }))).toMatchObject({
      style: "night",
      format: "image/jpeg",
      tilematrixset: "web",
      year: "2023",
      key: "k",
    });
  });

  it("has only what the layer has", async () => {
    const limits = `<TileMatrixSetLimits><TileMatrixLimits><TileMatrix>L2</TileMatrix><MinTileRow>1</MinTileRow><MaxTileRow>2</MaxTileRow><MinTileCol>1</MinTileCol><MaxTileCol>1</MaxTileCol></TileMatrixLimits></TileMatrixSetLimits>`;
    const tiles = await tilesOf({ limits });
    expect(tiles).toMatchObject({ minZoom: 2, maxZoom: 2 });
    expect(tiles.urlOf({ x: 1, y: 2, z: 2 })).toBeDefined();
    expect(tiles.urlOf({ x: 2, y: 2, z: 2 })).toBeUndefined();
  });

  it.each([
    ["170 1", "-170 20", undefined],
    ["-200 1", "-1 20", undefined],
    ["-20 -10", "30 40", [-20, -10, 30, 40]],
  ])("has the area of the layer in degrees: %s, %s", async (lower, upper, bounds) => {
    expect((await tilesOf({ box: box(lower, upper) })).bounds).toEqual(bounds);
  });

  it("has one area around several", async () => {
    const boxes = box("-20 -10", "0 0") + box("5 -5", "30 40");
    expect((await tilesOf({ box: boxes })).bounds).toEqual([-20, -10, 30, 40]);
  });

  it("says what is there when something is missing", async () => {
    await expect(tilesOf({}, { layer: "rails" })).rejects.toThrow(
      'The WMTS server has no layer "rails", only "roads"',
    );
    await expect(tilesOf({ formats: ["text/mvt"] })).rejects.toThrow(
      "has no images, only text/mvt",
    );
    await expect(tilesOf({ sets: ["rd"] })).rejects.toThrow("only in EPSG:28992 (rd)");
    await expect(tilesOf({}, {}, DEGREES)).rejects.toThrow("only in EPSG:3857 (web)");
    await expect(tilesOf({ sets: ["web", "rd"] }, { matrixSet: "rd" })).rejects.toThrow("(rd)");
    await expect(tilesOf({ sets: ["half"] })).rejects.toThrow("do not fit to the zooms of the map");
  });
});

describe("chooseTiles for a map that can have several grids", () => {
  const MAPS = [DEGREES, WEB_MERCATOR];
  const choose = async (sets: readonly string[], limits = ""): Promise<WMTSTiles> => {
    description = describeLayer({ sets, limits });
    const capabilities = await loadCapabilities(`https://tiles.example/several/${++count}`);
    return chooseTiles(capabilities, MAPS, { layer: "roads" });
  };

  it("has the tiles of the one that they fit to", async () => {
    const web = await choose(["rd", "web"]);
    expect([web.map, web.source.grid.id]).toEqual([WEB_MERCATOR, "web"]);
    const degrees = await choose(["degrees"]);
    expect([degrees.map, degrees.source.grid.id]).toEqual([DEGREES, "degrees"]);
    expect(degrees.urlOf({ x: 1, y: 0, z: 0 })).toBeUndefined();
    expect(degrees.urlOf({ x: 1, y: 1, z: 1 })).toMatch(/TileMatrix=L1&TileRow=1&TileCol=1/i);
  });

  it("has the one with the most zooms, and else the first", async () => {
    expect((await choose(["web", "degrees"])).map).toBe(DEGREES);
    const capabilities = await loadCapabilities(`https://tiles.example/several/${count}`);
    const layer = { layer: "roads" };
    expect(chooseTiles(capabilities, [WEB_MERCATOR, DEGREES], layer).map).toBe(WEB_MERCATOR);
    expect(chooseTiles(capabilities, DEGREES, layer).map).toBe(DEGREES);
    const short = { ...DEGREES, at: (zoom: number) => DEGREES.at(zoom < 2 ? zoom : 99) };
    expect(chooseTiles(capabilities, [short, WEB_MERCATOR], layer).map).toBe(WEB_MERCATOR);
  });

  it("says which ones there could be when none fits", async () => {
    await expect(choose(["rd"])).rejects.toThrow(
      'The layer "roads" has no tiles for a map in EPSG:4326 or EPSG:3857, only in EPSG:28992 (rd)',
    );
  });
});

describe("askWMTS", () => {
  const TILE = { x: 4, y: 2, z: 3 };

  it("asks about a place in a tile, in JSON if there is some", async () => {
    const { signal } = new AbortController();
    const features = await askWMTS(await tilesOf(), TILE, [0.5, 1], { init: { signal } });
    expectTypeOf(features).toEqualTypeOf<readonly LayerFeature[] | undefined>();
    expect(features).toEqual([
      { layer: "roads", id: 1, properties: { name: "A1" }, source: FEATURE },
    ]);
    expect(parametersOf(lastUrl())).toMatchObject({
      request: "GetFeatureInfo",
      tilematrix: "L3",
      tilecol: "4",
      tilerow: "2",
      i: "128",
      j: "255",
      infoformat: "application/json",
    });
    expect(request.mock.lastCall?.[1]).toEqual({ signal });
  });

  it("asks with the template of the server", async () => {
    const more = `<ResourceURL format="application/geo+json" resourceType="FeatureInfo" template="https://rest.example/info/{TileMatrix}/{TileRow}/{TileCol}/{J}/{I}"/>`;
    await askWMTS(await tilesOf({ infoFormats: [], more }), TILE, [0, 0]);
    expect(lastUrl()).toBe("https://rest.example/info/L3/2/4/0/0");
  });

  it("knows JSON of features too", async () => {
    await askWMTS(
      await tilesOf({ infoFormats: ["text/html", "application/geo+json"] }),
      TILE,
      [0, 0],
    );
    expect(parametersOf(lastUrl())["infoformat"]).toBe("application/geo+json");
  });

  it("takes GML for a reader, and else the first format or the one that is asked for", async () => {
    const infoFormats = ["text/html", "application/gml+xml"];
    await askWMTS(await tilesOf({ infoFormats }), TILE, [0, 0], { readInfo });
    expect(parametersOf(lastUrl())["infoformat"]).toBe("application/gml+xml");
    await askWMTS(await tilesOf({ infoFormats: ["text/html"] }), TILE, [0, 0], { readInfo });
    expect(parametersOf(lastUrl())["infoformat"]).toBe("text/html");
    await askWMTS(await tilesOf(), TILE, [0, 0], { readInfo, infoFormat: "text/plain" });
    expect(parametersOf(lastUrl())["infoformat"]).toBe("text/plain");
    await askWMTS(await tilesOf({ infoFormats }), TILE, [0, 0]);
    expect(parametersOf(lastUrl())["infoformat"]).toBe("text/html");
  });

  it("knows at once when there is nothing to ask", async () => {
    const tiles = await tilesOf();
    expect(askWMTS(tiles, { x: 8, y: 0, z: 3 }, [0, 0])).toBeUndefined();
    expect(askWMTS(await tilesOf({ infoFormats: [] }), TILE, [0, 0])).toBeUndefined();
  });
});
