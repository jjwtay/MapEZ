// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { featureOf, featuresOfContent, type LayerFeature, loadFeatures } from "../src/index.js";

const URL_OF_SERVER = "https://ows.example/info";
const request = vi.fn<typeof fetch>();
const options = { server: "WMS", infoFormat: "application/json", layers: ["roads"] } as const;

const answer = (text: string, type = "application/json", status = 200): void => {
  request.mockImplementation(
    async () => new Response(text, { status, headers: { "content-type": type } }),
  );
};
const collection = (...features: readonly object[]): string =>
  JSON.stringify({ type: "FeatureCollection", features });

beforeEach(() => vi.stubGlobal("fetch", request));
afterEach(() => vi.unstubAllGlobals());

describe("loadFeatures", () => {
  it("reads GeoJSON into features", async () => {
    const one = { type: "Feature", id: 7, geometry: null, properties: { name: "A1" } };
    const two = { type: "Feature", id: "", geometry: null, properties: null };
    answer(collection(one, two));
    const { signal } = new AbortController();
    const features = await loadFeatures(URL_OF_SERVER, { ...options, init: { signal } });
    expectTypeOf(features).toEqualTypeOf<readonly LayerFeature[]>();
    expect(features).toEqual([
      { layer: "roads", id: 7, properties: { name: "A1" }, source: one },
      { layer: "roads", properties: {}, source: two },
    ]);
    expect(request).toHaveBeenLastCalledWith(URL_OF_SERVER, { signal });
  });

  it("has nothing for an empty answer", async () => {
    answer(" \n");
    expect(await loadFeatures(URL_OF_SERVER, options)).toEqual([]);
    answer(collection());
    expect(await loadFeatures(URL_OF_SERVER, options)).toEqual([]);
  });

  it("finds the layer of a feature by its id when there are several", async () => {
    const ids = ["roads.1", "rails.2", "other.3", 4];
    answer(collection(...ids.map((id) => ({ type: "Feature", id }))));
    const layers = ["topp:roads", "rails"];
    const features = await loadFeatures(URL_OF_SERVER, { ...options, layers });
    expect(features.map(({ layer }) => layer)).toEqual([
      "topp:roads",
      "rails",
      undefined,
      undefined,
    ]);
  });

  it("reads other formats with readInfo, which can take its time", async () => {
    answer("<b>A1</b>", "text/html; charset=utf-8");
    const features = await loadFeatures(URL_OF_SERVER, {
      ...options,
      layers: ["topp:roads"],
      readInfo: async (text, type) => [
        { layer: "roads", properties: { text, type }, source: text },
      ],
    });
    const properties = { text: "<b>A1</b>", type: "text/html; charset=utf-8" };
    expect(features).toEqual([{ layer: "topp:roads", properties, source: "<b>A1</b>" }]);
  });

  it.each([
    [
      '<ServiceExceptionReport><ServiceException code="X">Can&#39;t</ServiceException></ServiceExceptionReport>',
      "The WMS server has an error: Can't",
    ],
    [
      '<ows:ExceptionReport xmlns:ows="http://www.opengis.net/ows/1.1"><ows:Exception exceptionCode="Y"><ows:ExceptionText>Not here</ows:ExceptionText></ows:Exception></ows:ExceptionReport>',
      "The WMS server has an error: Not here",
    ],
    ['<ServiceException code="NoText"/>', "NoText"],
  ])("throws the error of the server: %s", async (text, message) => {
    answer(text, "text/xml", 400);
    await expect(loadFeatures(URL_OF_SERVER, options)).rejects.toThrow(message);
  });

  it("says what is wrong with any other answer", async () => {
    answer("Gone", "text/plain", 410);
    await expect(loadFeatures(URL_OF_SERVER, { ...options, server: "WMTS" })).rejects.toThrow(
      "The WMTS server answers with HTTP status 410",
    );
    answer("<p>Hi</p>", "text/html");
    await expect(loadFeatures(URL_OF_SERVER, options)).rejects.toThrow(
      "The WMS server answers in text/html, which is not GeoJSON. Set another infoFormat, or a readInfo that reads it",
    );
    // Without a type, it should be what was asked for.
    request.mockImplementation(async () => new Response(new TextEncoder().encode("Hi")));
    await expect(loadFeatures(URL_OF_SERVER, options)).rejects.toThrow("in application/json");
    answer('{"a": 1}');
    await expect(loadFeatures(URL_OF_SERVER, options)).rejects.toThrow("not GeoJSON");
  });
});

describe("featuresOfContent", () => {
  it("takes what a worker has, in any form", () => {
    const one = { type: "Feature", id: 1, properties: { name: "one" } };
    const feature = { layer: "a", id: 1, properties: { name: "one" }, source: one };
    expect(featuresOfContent(one, "a")).toEqual([feature]);
    expect(featuresOfContent([one, one], "a")).toEqual([feature, feature]);
    expect(featuresOfContent({ wind: 12 }, "a")).toEqual([
      { layer: "a", properties: { wind: 12 }, source: { wind: 12 } },
    ]);
    expect(featuresOfContent("text", "a")).toEqual([
      { layer: "a", properties: {}, source: "text" },
    ]);
  });
});

describe("featureOf", () => {
  it("leaves out what is not known", () => {
    const feature = featureOf({ layer: undefined, id: "", properties: {}, source: 1 });
    expect(Object.keys(feature)).toEqual(["properties", "source"]);
    expect(Object.keys(featureOf({ layer: "a", id: 0, properties: {}, source: 1 }))).toEqual([
      "layer",
      "id",
      "properties",
      "source",
    ]);
  });
});
