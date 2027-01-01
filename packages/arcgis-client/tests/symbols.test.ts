// @vitest-environment jsdom
import { type FeatureStyle, PLAIN_STYLE } from "@mapez/client-core";
import { describe, expect, it } from "vitest";
import { ArcGISFeatures, loadFeatureLayer } from "../src/index.js";
import { answers, SERVER, useServer } from "./server.js";

const LAYER = `${SERVER}/rest/services/Signs/FeatureServer/0`;

useServer({});

/** The style of a feature for what the service says about drawing. */
async function styleIn(
  drawingInfo: unknown,
  properties: Readonly<Record<string, unknown>> = {},
): Promise<FeatureStyle | undefined> {
  answers["0"] = () => ({ geometryType: "esriGeometryPoint", drawingInfo });
  return new ArcGISFeatures(await loadFeatureLayer(LAYER)).styleOf({
    properties,
    source: undefined,
  });
}

const styleOf = (symbol: unknown): Promise<FeatureStyle | undefined> =>
  styleIn({ renderer: { type: "simple", symbol } });

const line = (style: string, width = 3): object => ({
  type: "esriSLS",
  style,
  color: [255, 0, 0, 255],
  width,
});
const dot = (red: number): object => ({
  type: "esriSMS",
  style: "esriSMSCircle",
  color: [red, 0, 0, 255],
  size: 6,
});
const fillOf = (red: number): string => `rgba(${red}, 0, 0, 1)`;

describe("the symbols of a layer", () => {
  it("has areas", async () => {
    const color = [1, 2, 3, 51];
    expect(
      await styleOf({
        type: "esriSFS",
        style: "esriSFSSolid",
        color,
        outline: line("esriSLSSolid"),
      }),
    ).toEqual({ fill: "rgba(1, 2, 3, 0.2)", stroke: "rgba(255, 0, 0, 1)", width: 4 });
    expect(await styleOf({ type: "esriSFS", style: "esriSFSSolid", color, outline: null })).toEqual(
      {
        fill: "rgba(1, 2, 3, 0.2)",
      },
    );
    // It is there, but not seen.
    expect(await styleOf({ type: "esriSFS", style: "esriSFSNull", color })).toEqual({
      fill: "transparent",
    });
    expect(await styleOf({ type: "esriSFS", style: "esriSFSSolid" })).toEqual({
      fill: "transparent",
    });
    expect(await styleOf({ type: "esriSFS", style: "esriSFSSolid", color: [1, 2, 3] })).toEqual({
      fill: "rgba(1, 2, 3, 1)",
    });
    // Lines in it cover only a part.
    expect(
      await styleOf({ type: "esriSFS", style: "esriSFSCross", color: [1, 2, 3, 255] }),
    ).toEqual({ fill: "rgba(1, 2, 3, 0.3)" });
  });

  it("has lines, in points of 1/72 inch", async () => {
    expect(await styleOf(line("esriSLSSolid"))).toEqual({ stroke: "rgba(255, 0, 0, 1)", width: 4 });
    expect(await styleOf(line("esriSLSDash"))).toMatchObject({ dash: [16, 12] });
    expect(await styleOf(line("esriSLSDashDotDot"))).toMatchObject({
      dash: [32, 12, 4, 12, 4, 12],
    });
    expect(await styleOf(line("esriSLSNull"))).toEqual({});
    expect(await styleOf(line("esriSLSSolid", 0))).toEqual({});
  });

  it("has symbols of points", async () => {
    expect(
      await styleOf({
        type: "esriSMS",
        style: "esriSMSDiamond",
        color: [0, 0, 0, 255],
        size: 9,
        angle: 30,
        xoffset: 3,
        yoffset: 6,
        outline: { color: [255, 255, 255, 255], width: 1.5 },
      }),
    ).toEqual({
      shape: "diamond",
      fill: "rgba(0, 0, 0, 1)",
      stroke: "rgba(255, 255, 255, 1)",
      width: 2,
      size: 12,
      // ArcGIS turns to the left and has its offsets up.
      angle: -30,
      offset: [4, -8],
    });
    expect(
      await styleOf({ type: "esriSMS", style: "esriSMSX", color: [9, 0, 0, 255], size: 6 }),
    ).toEqual({ shape: "x", fill: fillOf(9), size: 8 });
  });

  it("has pictures", async () => {
    const picture = { type: "esriPMS", url: "04d1", width: 15, height: 30 };
    expect(
      await styleOf({ ...picture, imageData: "aGk=", contentType: "image/png" }),
    ).toMatchObject({ picture: "data:image/png;base64,aGk=", size: [20, 40] });
    expect(await styleOf({ ...picture, imageData: "aGk=" })).toMatchObject({
      picture: "data:image/png;base64,aGk=",
    });
    expect(await styleOf(picture)).toMatchObject({ picture: `${LAYER}/images/04d1` });
    expect(await styleOf({ ...picture, url: "https://img.example/a.svg" })).toMatchObject({
      picture: "https://img.example/a.svg",
      // For when it cannot be loaded.
      fill: PLAIN_STYLE.fill,
    });
  });

  it.each([
    undefined,
    {},
    { renderer: { type: "simple", symbol: { type: "CIMSymbolReference" } } },
    { renderer: { type: "simple", symbol: { type: "esriTS" } } },
    { renderer: { type: "heatmap", field: "a" } },
    { renderer: { type: "uniqueValue", valueExpression: "$feature.a", uniqueValueInfos: [] } },
    { renderer: { type: "classBreaks", valueExpression: "$feature.a", classBreakInfos: [] } },
  ])("has a plain style for what it does not know: %j", async (drawingInfo) => {
    expect(await styleIn(drawingInfo)).toEqual(PLAIN_STYLE);
  });

  it("has a symbol for each value", async () => {
    const renderer = {
      type: "uniqueValue",
      field1: "kind",
      uniqueValueInfos: [
        { value: "1", symbol: dot(1) },
        { value: "<Null>", symbol: dot(2) },
        { value: "odd", symbol: { type: "esriTS" } },
      ],
    };
    expect(await styleIn({ renderer }, { kind: 1 })).toMatchObject({ fill: fillOf(1) });
    expect(await styleIn({ renderer }, { kind: null })).toMatchObject({ fill: fillOf(2) });
    expect(await styleIn({ renderer }, { kind: "odd" })).toEqual(PLAIN_STYLE);
    // The service does not draw the others either.
    expect(await styleIn({ renderer }, { kind: 3 })).toBeUndefined();
    const withDefault = { ...renderer, defaultSymbol: dot(3) };
    expect(await styleIn({ renderer: withDefault }, { kind: 3 })).toMatchObject({
      fill: fillOf(3),
    });
  });

  it("has a symbol for values of more fields", async () => {
    const renderer = {
      type: "uniqueValue",
      field1: "a",
      field2: "b",
      fieldDelimiter: "; ",
      uniqueValueInfos: [{ value: "x; 2", symbol: dot(1) }],
    };
    expect(await styleIn({ renderer }, { a: "x", b: 2 })).toMatchObject({ fill: fillOf(1) });
    expect(await styleIn({ renderer }, { a: "x", b: 3 })).toBeUndefined();
  });

  it("has a symbol for each range", async () => {
    const renderer = {
      type: "classBreaks",
      field: "size",
      minValue: 10,
      classBreakInfos: [
        { classMaxValue: 20, symbol: dot(1) },
        { classMaxValue: 30, symbol: dot(2) },
        { classMinValue: 40, classMaxValue: 50, symbol: dot(3) },
      ],
    };
    const fills = await Promise.all(
      [10, 20, 20.1, 30, 35, 40, 50, 9, 51, null].map(async (size) => {
        answers["0"] = () => ({ geometryType: "esriGeometryPoint", drawingInfo: { renderer } });
        const features = new ArcGISFeatures(await loadFeatureLayer(LAYER));
        return features.styleOf({ properties: { size }, source: undefined })?.fill;
      }),
    );
    const [one, two, three] = [1, 2, 3].map(fillOf);
    const none = undefined;
    expect(fills).toEqual([one, one, two, two, none, three, three, none, none, none]);
  });

  it.each([
    [{ normalizationType: "esriNormalizeByField", normalizationField: "all" }, 1],
    [{ normalizationType: "esriNormalizeByPercentOfTotal", normalizationTotal: 400 }, 2],
    [{ normalizationType: "esriNormalizeByLog" }, 3],
  ])("has ranges of a part of something: %j", async (normalization, red) => {
    const renderer = {
      type: "classBreaks",
      field: "size",
      minValue: 0,
      ...normalization,
      classBreakInfos: [
        { classMaxValue: 0.5, symbol: dot(1) },
        { classMaxValue: 2, symbol: dot(3) },
        { classMaxValue: 25, symbol: dot(2) },
      ],
    };
    expect(await styleIn({ renderer }, { size: 100, all: 200 })).toMatchObject({
      fill: fillOf(red),
    });
  });

  it("is as transparent as the layer", async () => {
    const renderer = { type: "simple", symbol: dot(1) };
    expect(await styleIn({ renderer, transparency: 40 })).toMatchObject({ opacity: 0.6 });
    expect(await styleIn({ renderer, transparency: 0 })).not.toHaveProperty("opacity");
    const visualVariables = [
      { type: "transparencyInfo", field: "fog", stops: [{ value: 0, transparency: 50 }] },
    ];
    const both = { renderer: { ...renderer, visualVariables }, transparency: 40 };
    expect(await styleIn(both, { fog: 0 })).toMatchObject({ opacity: 0.3 });
  });

  it("changes with other values of the feature", async () => {
    const renderer = {
      type: "simple",
      symbol: dot(1),
      visualVariables: [
        {
          type: "sizeInfo",
          field: "size",
          stops: [
            { value: 10, size: 3 },
            { value: 20, size: 9 },
          ],
        },
        {
          type: "colorInfo",
          field: "heat",
          normalizationField: "all",
          stops: [
            { value: 0, color: [0, 0, 0, 255] },
            { value: 1, color: [200, 100, 50, 0] },
          ],
        },
        { type: "transparencyInfo", field: "fog", stops: [{ value: 0, transparency: 25 }] },
        { type: "rotationInfo", field: "wind" },
      ],
    };
    expect(
      await styleIn({ renderer }, { size: 15, heat: 5, all: 10, fog: 3, wind: 90 }),
    ).toMatchObject({ size: 8, fill: "rgba(100, 50, 25, 0.5)", opacity: 0.75, angle: 90 });
    expect(await styleIn({ renderer }, { size: 5, heat: 20, all: 10 })).toMatchObject({
      size: 4,
      fill: "rgba(200, 100, 50, 0)",
    });
    expect(await styleIn({ renderer }, { size: 99 })).toMatchObject({ size: 12 });
    // Without a value, it has its own.
    expect(await styleIn({ renderer }, { size: null })).toMatchObject({
      size: 8,
      fill: fillOf(1),
    });
  });

  it("has a size between two, and a direction from the east", async () => {
    const renderer = {
      type: "simple",
      symbol: dot(1),
      visualVariables: [
        {
          type: "sizeInfo",
          field: "size",
          minSize: 3,
          maxSize: 9,
          minDataValue: 10,
          maxDataValue: 20,
        },
        { type: "rotationInfo", field: "wind", rotationType: "arithmetic" },
      ],
    };
    expect(await styleIn({ renderer }, { size: 15, wind: 30 })).toMatchObject({
      size: 8,
      angle: 60,
    });
    const old = {
      type: "simple",
      symbol: dot(1),
      rotationExpression: "[wind]",
      rotationType: "geographic",
    };
    expect(await styleIn({ renderer: old }, { wind: 30 })).toMatchObject({ angle: 30 });
  });

  it("has wider lines and larger pictures too", async () => {
    const visualVariables = [
      { type: "sizeInfo", field: "size", stops: [{ value: 1, size: 9 }] },
      { type: "colorInfo", field: "size", stops: [{ value: 1, color: [1, 1, 1, 255] }] },
    ];
    const drawn = (symbol: object): object => ({
      renderer: { type: "simple", symbol, visualVariables },
    });
    expect(await styleIn(drawn(line("esriSLSSolid")), { size: 1 })).toEqual({
      stroke: "rgba(1, 1, 1, 1)",
      width: 12,
    });
    const picture = { type: "esriPMS", url: "a", width: 10, height: 20 };
    expect(await styleIn(drawn(picture), { size: 1 })).toMatchObject({ size: [6, 12] });
    // An area has no size.
    const solid = { type: "esriSFS", style: "esriSFSSolid", color: [9, 9, 9, 255] };
    expect(await styleIn(drawn(solid), { size: 1 })).toEqual({ fill: "rgba(1, 1, 1, 1)" });
  });

  it("does not make a symbol as large as its outline should be", async () => {
    const sizes = { type: "sizeInfo", field: "size", stops: [{ value: 1, size: 9 }] };
    const renderer = {
      type: "simple",
      symbol: dot(1),
      visualVariables: [{ ...sizes, target: "outline" }],
    };
    expect(await styleIn({ renderer }, { size: 1 })).toMatchObject({ size: 8 });
  });
});
