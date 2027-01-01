// @vitest-environment jsdom
import { type MapPoint, WEB_MERCATOR } from "@mapez/client-core";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ArcGISImage,
  type ArcGISImageOptions,
  loadService,
  type PixelValue,
} from "../src/index.js";
import { answers, asked, IMAGE, last, TILE_INFO, useServer } from "./server.js";

const DESCRIPTION = {
  capabilities: "Image,Metadata",
  bandNames: ["Red", "Green", "Infrared"],
  singleFusedMapCache: true,
  tileInfo: TILE_INFO,
};

useServer({ ImageServer: () => DESCRIPTION, identify: () => ({ value: "12.5" }) });

const imageOf = async (options: ArcGISImageOptions = {}): Promise<ArcGISImage> =>
  new ArcGISImage(await loadService(IMAGE), options);

const PART = { crs: "EPSG:3857", box: [0, 10, 20, 30], width: 400, height: 200 } as const;
const PLACE: MapPoint = { crs: "EPSG:3857", point: [1000, 2000], resolution: 10 };

const parametersOf = (url: string): Record<string, string> =>
  Object.fromEntries(new URL(url).searchParams);

describe("ArcGISImage", () => {
  it("is shown by the tiles of the service if they have what is asked for", async () => {
    expect((await imageOf()).shownBy).toBe("tiles");
    expect((await imageOf()).tilesFor(WEB_MERCATOR)).toMatchObject({ maxZoom: 5 });
    expect((await imageOf({ rasterFunction: "Slope" })).shownBy).toBe("image");
    expect((await imageOf({ bands: ["Red"] })).shownBy).toBe("image");
    expect((await imageOf({ params: { time: 1 } })).shownBy).toBe("image");
  });

  it("has the address of an image of a part of a map", async () => {
    const url = (await imageOf()).imageUrl(PART);
    expect(url).toMatch(`${IMAGE}/exportImage?`);
    expect(parametersOf(url)).toEqual({
      bbox: "0,10,20,30",
      bboxSR: "3857",
      imageSR: "3857",
      size: "400,200",
      format: "jpgpng",
      f: "image",
    });
  });

  it("has options for it", async () => {
    const image = await imageOf({ rasterFunction: "Slope", bands: ["Infrared", 0, "7"] });
    expect(parametersOf(image.imageUrl(PART))).toMatchObject({
      renderingRule: '{"rasterFunction":"Slope"}',
      bandIds: "2,0,7",
    });
    const rule = ' {"rasterFunction":"Hillshade","rasterFunctionArguments":{"Azimuth":1}}';
    expect(
      parametersOf((await imageOf({ rasterFunction: rule })).imageUrl(PART))["renderingRule"],
    ).toBe(rule.trim());
    await expect(imageOf({ bands: ["Blue"] })).rejects.toThrow('has no band "Blue"');
  });
});

describe("valueAt of an ArcGISImage", () => {
  it("asks for the value of a pixel", async () => {
    const image = await imageOf({ rasterFunction: "Slope" });
    const { signal } = new AbortController();
    const value = await image.valueAt(PLACE, { signal });
    expectTypeOf(value).toEqualTypeOf<PixelValue | undefined>();
    expect(value).toEqual({ value: 12.5, values: [12.5], source: { value: "12.5" } });
    const { geometry = "", pixelSize = "", ...parameters } = last("identify");
    const spatialReference = { wkid: 3857 };
    expect(JSON.parse(geometry)).toEqual({ x: 1000, y: 2000, spatialReference });
    expect(JSON.parse(pixelSize)).toEqual({ x: 10, y: 10, spatialReference });
    expect(parameters).toEqual({
      geometryType: "esriGeometryPoint",
      returnGeometry: "false",
      returnCatalogItems: "false",
      f: "json",
    });
    expect(asked("identify")[0]?.init).toEqual({ signal });
    await image.valueAt(PLACE, { rasterFunction: "Aspect" });
    expect(last("identify")["renderingRule"]).toBe('{"rasterFunction":"Aspect"}');
  });

  it.each([
    ["589, 760, 641", [589, 760, 641]],
    ["1 2 3", [1, 2, 3]],
    ["NoData, 7", [Number.NaN, 7]],
  ])("reads the bands of %s", async (value, values) => {
    answers["identify"] = () => ({ value });
    expect(await (await imageOf()).valueAt(PLACE)).toMatchObject({ value: values[0], values });
  });

  it.each(["NoData", "NoData, NoData", "", undefined])("has none for %j", async (value) => {
    answers["identify"] = () => ({ value });
    expect(await (await imageOf()).valueAt(PLACE)).toBeUndefined();
  });

  it("knows at once when the service cannot say", async () => {
    answers["ImageServer"] = () => ({ ...DESCRIPTION, capabilities: "Metadata" });
    expect((await imageOf()).valueAt(PLACE)).toBeUndefined();
    expect(asked("identify")).toEqual([]);
  });
});
