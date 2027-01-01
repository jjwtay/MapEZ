// @vitest-environment jsdom
import { imageAround, type LayerFeature } from "@mapez/client-core";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { askWMS, askWMSImage } from "../src/index.js";

const request = vi.fn<typeof fetch>();

/** The parameters of the last request, with their names in lower case. */
const asked = (): Record<string, string> => {
  const { searchParams } = new URL(String(request.mock.lastCall?.[0]));
  return Object.fromEntries([...searchParams].map(([name, value]) => [name.toLowerCase(), value]));
};

const FEATURE = { type: "Feature", id: "roads.1", properties: { name: "A1" } };

beforeEach(() => {
  request.mockReset();
  request.mockImplementation(async () =>
    Response.json({ type: "FeatureCollection", features: [FEATURE] }),
  );
  vi.stubGlobal("fetch", request);
});
afterEach(() => vi.unstubAllGlobals());

const PLACE = imageAround({ crs: "EPSG:3857", point: [1000, 2000], resolution: 10 });

describe("askWMS", () => {
  it("asks about a place in a map, and has the features", async () => {
    const { signal } = new AbortController();
    const url = "https://wms.example/ows?map=a.map";
    const features = await askWMS(url, PLACE, { layers: ["topp:roads"], init: { signal } });
    expectTypeOf(features).toEqualTypeOf<readonly LayerFeature[]>();
    expect(features).toEqual([
      { layer: "topp:roads", id: "roads.1", properties: { name: "A1" }, source: FEATURE },
    ]);
    expect(String(request.mock.lastCall?.[0])).toMatch(/^https:\/\/wms\.example\/ows\?/);
    expect(request.mock.lastCall?.[1]).toEqual({ signal });
    expect(asked()).toEqual({
      map: "a.map",
      service: "WMS",
      version: "1.1.1",
      request: "GetFeatureInfo",
      layers: "topp:roads",
      query_layers: "topp:roads",
      styles: "",
      format: "image/png",
      srs: "EPSG:3857",
      bbox: "495,1495,1505,2505",
      width: "101",
      height: "101",
      x: "50",
      y: "50",
      info_format: "application/json",
      feature_count: "10",
    });
  });

  it("has options for what to ask", async () => {
    const readInfo = vi.fn<() => readonly LayerFeature[]>(() => []);
    await askWMS(
      "https://wms.example/ows",
      { ...PLACE, crs: "EPSG:4326" },
      {
        version: "1.3.0",
        layers: ["roads", "rails"],
        queryLayers: ["rails"],
        infoFormat: "text/html",
        featureCount: 3,
        params: { TIME: "2024-01-01", CQL_FILTER: "a = 1" },
        readInfo,
      },
    );
    expect(asked()).toMatchObject({
      version: "1.3.0",
      crs: "EPSG:4326",
      // The latitude is first.
      bbox: "1495,495,2505,1505",
      layers: "roads,rails",
      query_layers: "rails",
      info_format: "text/html",
      feature_count: "3",
      time: "2024-01-01",
      cql_filter: "a = 1",
      i: "50",
      j: "50",
    });
    expect(readInfo).toHaveBeenCalledOnce();
  });

  it("takes an address on the server of the page", async () => {
    await askWMS("/ows", PLACE, { layers: ["roads"] });
    expect(String(request.mock.lastCall?.[0])).toMatch(`${location.origin}/ows?`);
  });

  it("rejects what cannot be asked, and the errors of the server", async () => {
    await expect(askWMS("https://wms.example/ows", PLACE, { layers: [] })).rejects.toThrow(
      "layers",
    );
    request.mockImplementation(
      async () => new Response("<ServiceException>No such layer</ServiceException>"),
    );
    await expect(askWMS("https://wms.example/ows", PLACE, { layers: ["a"] })).rejects.toThrow(
      "The WMS server has an error: No such layer",
    );
  });
});

describe("askWMSImage", () => {
  const IMAGE =
    "https://wms.example/ows?map=a.map&service=WMS&request=GetMap&version=1.1.1&layers=roads,rails&styles=plain,&format=image/jpeg&srs=EPSG:3857&bbox=0,0,1,1&width=256&height=128&time=2024-01-01";

  it("asks about a place in an image, which has all of its parameters", async () => {
    const features = await askWMSImage(IMAGE, [0.5, 0.25]);
    expect(features).toMatchObject([{ layer: "roads", id: "roads.1" }]);
    expect(Object.fromEntries(new URL(String(request.mock.lastCall?.[0])).searchParams)).toEqual({
      map: "a.map",
      service: "WMS",
      version: "1.1.1",
      layers: "roads,rails",
      styles: "plain,",
      format: "image/jpeg",
      srs: "EPSG:3857",
      bbox: "0,0,1,1",
      width: "256",
      height: "128",
      time: "2024-01-01",
      request: "GetFeatureInfo",
      query_layers: "roads,rails",
      info_format: "application/json",
      feature_count: "10",
      x: "128",
      y: "32",
    });
  });

  it("writes it as the version and the image have it", async () => {
    const image = IMAGE.replace("1.1.1", "1.3.0")
      .replace("srs", "crs")
      .replace(/([?&])(\w+)=/g, (_, sign, name) => `${sign}${name.toUpperCase()}=`);
    await askWMSImage(`${image}&EXCEPTIONS=INIMAGE`, [0, 1], {
      queryLayers: ["rails"],
      infoFormat: "text/xml",
      featureCount: 2,
      readInfo: () => [],
      init: { credentials: "include" },
    });
    const { search, searchParams } = new URL(String(request.mock.lastCall?.[0]));
    expect(search).toContain("QUERY_LAYERS=rails");
    expect(searchParams.getAll("REQUEST")).toEqual(["GetFeatureInfo"]);
    expect(asked()).toMatchObject({
      i: "0",
      j: "127",
      info_format: "text/xml",
      feature_count: "2",
    });
    expect(asked()).not.toHaveProperty("exceptions");
    expect(asked()).not.toHaveProperty("x");
    expect(request.mock.lastCall?.[1]).toEqual({ credentials: "include" });
  });

  it("takes an address on the server of the page", async () => {
    await askWMSImage(IMAGE.replace("https://wms.example", ""), [0, 0]);
    expect(String(request.mock.lastCall?.[0])).toMatch(`${location.origin}/ows?`);
  });

  it("rejects an address that is not of an image", async () => {
    await expect(askWMSImage("https://wms.example/a.png", [0, 0])).rejects.toThrow(
      "not the address of a WMS image",
    );
  });
});
