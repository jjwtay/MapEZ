// @vitest-environment jsdom
import type { ShownImage } from "@mapez/client-core";
import { describe, expect, it } from "vitest";
import { wmsImageUrl, type WMSImageOptions } from "../src/index.js";

const IMAGE: ShownImage = { crs: "EPSG:4326", box: [0, 45, 45, 90], width: 256, height: 128 };

/** The parameters of an address. */
const parametersOf = (options: WMSImageOptions, image = IMAGE): Record<string, string> =>
  Object.fromEntries(
    new URL(wmsImageUrl("https://wms.example/ows?map=a.map", image, options)).searchParams,
  );

describe("wmsImageUrl", () => {
  it("is the address of an image, with the defaults of most maps", () => {
    expect(parametersOf({ layers: ["roads", "rivers"] })).toEqual({
      map: "a.map",
      SERVICE: "WMS",
      VERSION: "1.1.1",
      REQUEST: "GetMap",
      LAYERS: "roads,rivers",
      STYLES: ",",
      SRS: "EPSG:4326",
      BBOX: "0,45,45,90",
      WIDTH: "256",
      HEIGHT: "128",
      FORMAT: "image/jpeg",
    });
  });

  it("has a format that can be transparent, if it has to be", () => {
    expect(parametersOf({ layers: ["roads"], transparent: true })).toMatchObject({
      FORMAT: "image/png",
      TRANSPARENT: "TRUE",
    });
    const gif = { layers: ["roads"], transparent: true, format: "image/gif" };
    expect(parametersOf(gif)).toMatchObject({ FORMAT: "image/gif" });
    expect(parametersOf({ layers: ["roads"], transparent: false })).toMatchObject({
      FORMAT: "image/jpeg",
      TRANSPARENT: "FALSE",
    });
  });

  it("has the order of the coordinates that the version wants", () => {
    const options = { layers: ["roads"], version: "1.3.0" } as const;
    expect(parametersOf(options)).toMatchObject({ CRS: "EPSG:4326", BBOX: "45,0,90,45" });
    expect(parametersOf(options, { ...IMAGE, crs: "CRS:84" })).toMatchObject({
      CRS: "CRS:84",
      BBOX: "0,45,45,90",
    });
  });

  it("has styles, where the last ones can be missing, and other parameters", () => {
    const params = { TIME: "2024-01-01", CQL_FILTER: "a = 1" };
    expect(parametersOf({ layers: ["a", "b", "c"], styles: ["night"], params })).toMatchObject({
      STYLES: "night,,",
      ...params,
    });
  });

  it("can have an address on this server, and says what is wrong", () => {
    expect(wmsImageUrl("/ows", IMAGE, { layers: ["a"] })).toMatch(
      new RegExp(`^${location.origin}/ows\\?SERVICE=WMS`),
    );
    expect(() => wmsImageUrl("/ows", IMAGE, { layers: ["a"], styles: ["b", "c"] })).toThrow(
      "styles",
    );
  });
});
