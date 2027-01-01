// @vitest-environment jsdom
import { FeatureStore, type FeatureStyle, type ShapeFeature } from "@mapez/client-core";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type ArcGISFeatureOptions,
  ArcGISFeatures,
  loadFeatureLayer,
  logIn,
  RefusedError,
} from "../src/index.js";
import { answers, asked, last, refusal, SERVER, useServer } from "./server.js";

const ROADS = `${SERVER}/rest/services/Roads/FeatureServer/0`;

const DESCRIPTION = {
  name: "Roads",
  type: "Feature Layer",
  geometryType: "esriGeometryPolyline",
  copyrightText: "<b>The</b> city",
  objectIdField: "FID",
  fields: [{ name: "FID" }, { name: "name" }, { name: "kind" }],
  minScale: 100000,
  maxScale: 0,
  advancedQueryCapabilities: { supportsPagination: true },
};

const road = (id: number, more: object = {}): object => ({
  attributes: { FID: id, name: `Road ${id}` },
  geometry: {
    paths: [
      [
        [5, 52],
        [6, 53],
      ],
    ],
  },
  ...more,
});

/** To the right, as ArcGIS has the outside of an area. */
const square = (from: number, to: number): number[][] => [
  [from, from],
  [from, to],
  [to, to],
  [to, from],
  [from, from],
];
function hole(from: number, to: number): number[][] {
  const ring = square(from, to);
  ring.reverse();
  return ring;
}

useServer({ 0: () => DESCRIPTION, query: () => ({ features: [road(1)] }) });

const REQUEST = {
  box: [0, 45, 22.5, 67.5],
  detail: 0.004,
  signal: new AbortController().signal,
} as const;

async function featuresOf(options: ArcGISFeatureOptions = {}): Promise<ArcGISFeatures> {
  return new ArcGISFeatures(await loadFeatureLayer(ROADS), options);
}

async function pagesOf(features: ArcGISFeatures): Promise<readonly (readonly ShapeFeature[])[]> {
  const pages: (readonly ShapeFeature[])[] = [];
  for await (const page of features.load(REQUEST)) {
    pages.push(page);
  }
  return pages;
}

/** The features for an answer of the server. */
async function read(geometryType: string, geometries: readonly unknown[]) {
  answers["0"] = () => ({ ...DESCRIPTION, geometryType });
  answers["query"] = () => ({ features: geometries.map((geometry) => ({ geometry })) });
  return (await pagesOf(await featuresOf())).flat().map(({ geometry }) => geometry);
}

describe("loadFeatureLayer", () => {
  it("says what the layer is", async () => {
    expect(await loadFeatureLayer(ROADS)).toMatchObject({
      url: ROADS,
      name: "Roads",
      shapes: "lines",
      copyright: "The city",
      idField: "FID",
      minScale: 100000,
      maxScale: 0,
      hasPages: true,
    });
    expect(last("0")).toEqual({ f: "json" });
  });

  it("finds the id of a layer of a map service by its type", async () => {
    answers["0"] = () => ({
      geometryType: "esriGeometryPoint",
      fields: [
        { name: "a", type: "esriFieldTypeString" },
        { name: "b", type: "esriFieldTypeOID" },
      ],
      supportsPagination: true,
    });
    expect(await loadFeatureLayer(ROADS)).toMatchObject({
      shapes: "points",
      idField: "b",
      hasPages: true,
      minScale: 0,
    });
  });

  it.each([
    [{ layers: [{ id: 0 }] }, "Add the number of a layer"],
    [{ type: "Table", name: "Owners" }, "has no shapes"],
    [{ geometryType: "esriGeometryMultiPatch" }, "esriGeometryMultiPatch"],
  ])("says when it is not a layer that can be drawn: %j", async (answer, message) => {
    answers["0"] = () => answer;
    await expect(loadFeatureLayer(ROADS)).rejects.toThrow(message);
  });
});

describe("ArcGISFeatures", () => {
  it("asks for the features in a box", async () => {
    const [[feature] = []] = await pagesOf(await featuresOf());
    expect(feature).toEqual({
      layer: "Roads",
      id: 1,
      properties: { FID: 1, name: "Road 1" },
      source: road(1),
      geometry: {
        type: "MultiLineString",
        coordinates: [
          [
            [5, 52],
            [6, 53],
          ],
        ],
      },
    });
    expect(last("query")).toEqual({
      f: "json",
      where: "1=1",
      outFields: "*",
      geometry: "0,45,22.5,67.5",
      geometryType: "esriGeometryEnvelope",
      spatialRel: "esriSpatialRelIntersects",
      inSR: "4326",
      outSR: "4326",
      returnGeometry: "true",
      maxAllowableOffset: "0.004",
      geometryPrecision: "3",
      orderByFields: "FID",
      resultOffset: "0",
    });
  });

  it("has a filter, fields and other parameters", async () => {
    await pagesOf(
      await featuresOf({ where: "kind = 'A'", fields: ["name", "FID"], params: { time: "1,2" } }),
    );
    expect(last("query")).toMatchObject({
      where: "kind = 'A'",
      outFields: "FID,name",
      time: "1,2",
    });
  });

  it("asks for the fields that the symbols need, too", async () => {
    const renderer = {
      type: "uniqueValue",
      field1: "kind",
      field2: "state",
      uniqueValueInfos: [],
      rotationExpression: "[wind]",
      visualVariables: [{ type: "sizeInfo", field: "width", normalizationField: "all" }],
    };
    answers["0"] = () => ({ ...DESCRIPTION, drawingInfo: { renderer } });
    await pagesOf(await featuresOf({ fields: ["name"] }));
    expect(last("query")["outFields"]).toBe("FID,kind,state,width,all,wind,name");
  });

  it("loads points as they are, once for all zooms", async () => {
    expect((await featuresOf()).isSimplified).toBe(true);
    answers["0"] = () => ({ ...DESCRIPTION, geometryType: "esriGeometryPoint" });
    const features = await featuresOf();
    expect(features.isSimplified).toBe(false);
    await pagesOf(features);
    expect(last("query")).not.toHaveProperty("maxAllowableOffset");
    expect(last("query")).not.toHaveProperty("geometryPrecision");
  });

  it("loads all pages", async () => {
    answers["query"] = ({ parameters: { resultOffset } }) =>
      resultOffset === "0"
        ? { features: [road(1), road(2)], exceededTransferLimit: true }
        : { features: [road(3)] };
    const pages = await pagesOf(await featuresOf());
    expect(pages.map((page) => page.map(({ id }) => id))).toEqual([[1, 2], [3]]);
    expect(last("query")["resultOffset"]).toBe("2");
  });

  it("does not ask for ever when a server says that there is always more", async () => {
    answers["query"] = () => ({ features: [], exceededTransferLimit: true });
    await pagesOf(await featuresOf());
    expect(asked("query")).toHaveLength(1);
  });

  it("asks an old server without pages for smaller parts", async () => {
    answers["0"] = () => ({ ...DESCRIPTION, advancedQueryCapabilities: undefined });
    answers["query"] = ({ parameters: { geometry } }) =>
      geometry === "0,45,22.5,67.5"
        ? { features: [road(1)], exceededTransferLimit: true }
        : { features: [road(1), road(2)] };
    const pages = await pagesOf(await featuresOf());
    expect(pages.flat()).toHaveLength(9);
    expect(asked("query").map(({ parameters }) => parameters["geometry"])).toEqual([
      "0,45,22.5,67.5",
      "0,45,11.25,56.25",
      "11.25,45,22.5,56.25",
      "0,56.25,11.25,67.5",
      "11.25,56.25,22.5,67.5",
    ]);
    expect(last("query")).not.toHaveProperty("resultOffset");
    expect(last("query")).not.toHaveProperty("orderByFields");
  });

  it("stops with many features at the same place", async () => {
    answers["0"] = () => ({ ...DESCRIPTION, advancedQueryCapabilities: undefined });
    answers["query"] = ({ parameters: { geometry = "" } }) => ({
      features: [road(1)],
      exceededTransferLimit: geometry.startsWith("0,45,"),
    });
    await pagesOf(await featuresOf());
    expect(asked("query").length).toBeGreaterThan(20);
    expect(asked("query").length).toBeLessThan(60);
  });

  it("reads points", async () => {
    expect(
      await read("esriGeometryPoint", [{ x: 5, y: 52 }, { x: "NaN", y: "NaN" }, undefined]),
    ).toEqual([{ type: "Point", coordinates: [5, 52] }]);
    const points = [
      [5, 52],
      [6, 53],
    ];
    expect(await read("esriGeometryMultipoint", [{ points }])).toEqual([
      { type: "MultiPoint", coordinates: points },
    ]);
  });

  it("leaves out parts that are empty or broken", async () => {
    const path = [
      [5, 52],
      [6, 53],
    ];
    const broken = [[], [[5, null]], path];
    expect(await read("esriGeometryPolyline", [{ paths: broken }, { paths: [[]] }])).toEqual([
      { type: "MultiLineString", coordinates: [path] },
    ]);
    expect(await read("esriGeometryMultipoint", [{ points: [] }])).toEqual([]);
  });

  it("reads areas, with the holes where they belong", async () => {
    const one = square(0, 10);
    const two = square(20, 30);
    const holeInTwo = hole(22, 24);
    const holeInOne = hole(2, 4);
    const lost = hole(50, 60);
    expect(
      await read("esriGeometryPolygon", [
        { rings: [one] },
        { rings: [one, holeInTwo, two, holeInOne, lost] },
        { rings: [] },
      ]),
    ).toEqual([
      { type: "Polygon", coordinates: [one] },
      { type: "MultiPolygon", coordinates: [[one, holeInOne], [two, holeInTwo], [lost]] },
    ]);
  });

  it("knows at which scales the layer is shown", async () => {
    const features = await featuresOf();
    expect(features.isShownAt({ crs: "EPSG:3857", resolution: 10 })).toBe(true);
    expect(features.isShownAt({ crs: "EPSG:3857", resolution: 30 })).toBe(false);
    expect(features.isShownAt({ crs: "EPSG:4326", resolution: 0.0001 })).toBe(true);
    expect(features.isShownAt({ crs: "EPSG:4326", resolution: 0.001 })).toBe(false);
  });

  it("has the errors of the server, and uses its login", async () => {
    answers["query"] = () => refusal(400, "Cannot perform query", ["nope is no field"]);
    await expect(pagesOf(await featuresOf())).rejects.toThrow("nope is no field");
    answers["query"] = ({ parameters }) =>
      parameters["token"] === "t" ? { features: [road(1)] } : refusal(499, "Token Required");
    await expect(pagesOf(await featuresOf())).rejects.toThrow(RefusedError);
    await logIn(SERVER, { token: "t" });
    expect((await pagesOf(await featuresOf())).flat()).toHaveLength(1);
  });

  it("is a source for a store", async () => {
    const store = new FeatureStore(await featuresOf());
    const view = { box: [5, 52, 6, 53], resolution: 0.01 } as const;
    await store.load(view);
    expect(store.within(view)).toHaveLength(1);
  });

  it("has types", () => {
    expectTypeOf<ArcGISFeatures["styleOf"]>().returns.toEqualTypeOf<FeatureStyle | undefined>();
    expectTypeOf<ArcGISFeatureOptions["fields"]>().toEqualTypeOf<readonly string[] | undefined>();
  });
});
