// @vitest-environment jsdom
import { fittingGrid, WEB_MERCATOR } from "@mapez/client-core";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { type ArcGISService, loadImage, loadService, serverOf } from "../src/index.js";
import { answers, asks, MAP, png, refusal, SERVER, TILE_INFO, useServer } from "./server.js";

useServer({ MapServer: () => ({ capabilities: "Map,Query,Data" }), export: png });

describe("loadService", () => {
  it("asks what a service has, with what is in its address", async () => {
    const { signal } = new AbortController();
    const service = await loadService(`${MAP}/?key=k`, { signal });
    expectTypeOf(service).toEqualTypeOf<ArcGISService>();
    expect(asks.map(({ url }) => url.href)).toEqual([`${MAP}?key=k&f=json`]);
    expect(asks[0]?.init).toEqual({ signal });
    expect(service).toEqual({
      url: `${MAP}/?key=k`,
      capabilities: ["Map", "Query", "Data"],
      copyright: "",
      maxSize: [2048, 2048],
      sublayers: [],
      bands: [],
      tiles: undefined,
    });
  });

  it("reads the layers, the bands, the limits and the source", async () => {
    answers["MapServer"] = () => ({
      capabilities: "Map",
      copyrightText: 'Roads &amp; <a href="https://e.example">more</a> ',
      maxImageWidth: 4096,
      maxImageHeight: 1024,
      bandNames: ["Red", "Green"],
      layers: [
        { id: 0, name: "Traffic", subLayerIds: [1], minScale: 0, maxScale: 0 },
        { id: 1, name: "Jams", subLayerIds: null, minScale: 50000, maxScale: 1000 },
      ],
    });
    expect(await loadService(MAP)).toMatchObject({
      copyright: "Roads & more",
      maxSize: [4096, 1024],
      bands: ["Red", "Green"],
      sublayers: [
        { id: 0, name: "Traffic", children: [1], minScale: 0, maxScale: 0 },
        { id: 1, name: "Jams", children: [], minScale: 50000, maxScale: 1000 },
      ],
    });
  });

  it("has its tiles as a grid, with the levels that it shows", async () => {
    const { scale } = TILE_INFO.lods[4] ?? { scale: 0 };
    // Servers round their scales.
    const maxScale = Math.ceil(scale);
    const described = { singleFusedMapCache: true, tileInfo: TILE_INFO, maxScale };
    answers["MapServer"] = () => described;
    const { tiles } = await loadService(MAP);
    expect(tiles).toMatchObject({ crs: "EPSG:3857" });
    expect(tiles?.levels.map(({ id }) => id)).toEqual(["0", "1", "2", "3", "4"]);
    expect(tiles?.levels[1]).toEqual({
      id: "1",
      resolution: 78271.51696400007,
      corner: [-20037508.342787, 20037508.342787],
      tileSize: [256, 256],
    });
    expect(fittingGrid(WEB_MERCATOR, tiles ? [tiles] : [])?.tiles).toMatchObject({ maxZoom: 4 });
  });

  it.each([102100, 102113, 900913])("knows the older number %i of web mercator", async (wkid) => {
    const tileInfo = { ...TILE_INFO, spatialReference: { wkid } };
    answers["MapServer"] = () => ({ singleFusedMapCache: true, tileInfo });
    expect((await loadService(MAP)).tiles?.crs).toBe("EPSG:3857");
  });

  it.each([
    ["are only for each layer on its own", { singleFusedMapCache: false }],
    ["are numbers", { tileInfo: { ...TILE_INFO, format: "LERC2D" } }],
    ["are not described", { tileInfo: undefined }],
  ])("has none when they %s", async (_, other) => {
    answers["MapServer"] = () => ({ singleFusedMapCache: true, tileInfo: TILE_INFO, ...other });
    expect((await loadService(MAP)).tiles).toBeUndefined();
  });

  it.each([
    [() => refusal(400, "Invalid URL", ["Invalid URL", "Nope"]), "error: Invalid URL Nope (400)"],
    [() => new Response("", { status: 503 }), "answers with HTTP status 503"],
    [() => Response.json(refusal(0, "Busy"), { status: 500 }), "Busy (500)"],
    [() => new Response("<html></html>"), "Is the url that of a service?"],
  ])("says what is wrong with the answer: %#", async (answer, message) => {
    answers["MapServer"] = answer;
    await expect(loadService(MAP)).rejects.toThrow(message);
  });
});

describe("loadImage", () => {
  it("gives an image", async () => {
    expect(await loadImage(`${MAP}/export?f=image`)).toEqual({ width: 1, height: 1 });
  });

  it("can give it as WebGL wants it, and stop", async () => {
    const make = vi.fn<typeof createImageBitmap>();
    vi.stubGlobal("createImageBitmap", make);
    const { signal } = new AbortController();
    const bitmap = { imageOrientation: "flipY" } as const;
    await loadImage(`${MAP}/export`, { signal, bitmap });
    expect(make).toHaveBeenLastCalledWith(expect.any(Blob), bitmap);
    expect(asks[0]?.init).toEqual({ signal });
  });

  it("finds an error that is called an image, and says what else there is", async () => {
    const headers = { "content-type": "image/png" };
    answers["export"] = () => new Response(JSON.stringify(refusal(400, "Too big")), { headers });
    await expect(loadImage(`${MAP}/export`)).rejects.toThrow("Too big (400)");
    answers["export"] = () => new Response("<p>", { headers: { "content-type": "text/html" } });
    await expect(loadImage(`${MAP}/export`)).rejects.toThrow("with text/html");
  });
});

describe("serverOf", () => {
  it("is the address before /rest, without the query", () => {
    expect(serverOf(`${MAP}?token=t`)).toBe(SERVER);
    expect(serverOf(`${SERVER}/REST/services`)).toBe(SERVER);
    expect(serverOf(`${SERVER}/`)).toBe(SERVER);
    expect(serverOf("/gis/rest/services/A/MapServer")).toBe(`${location.origin}/gis`);
  });
});
