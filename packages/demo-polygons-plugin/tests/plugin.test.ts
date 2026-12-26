import type { PluginHost, RenderRequest } from "@map-worker/core/plugin";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PolygonsPlugin, { type Area, type PolygonsContract } from "../src/index.js";
import { encode, PolygonPacker } from "../src/internal/polygon-set.js";

interface Drawn {
  readonly fill: string;
  readonly rule: string;
  readonly points: readonly (readonly [number, number])[];
}

/** Stands in for the canvas of a worker, and notes the paths that are filled. */
class FakeCanvas {
  readonly drawn: Drawn[] = [];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  getContext() {
    const { drawn } = this;
    let points: [number, number][] = [];
    return {
      fillStyle: "",
      strokeStyle: "",
      beginPath: () => (points = []),
      moveTo: (x: number, y: number) => points.push([x, y]),
      lineTo: (x: number, y: number) => points.push([x, y]),
      closePath: () => {},
      fill(rule: string) {
        drawn.push({ fill: this.fillStyle, rule, points });
      },
      stroke: () => {},
    };
  }
}

const box = (west: number, south: number, east: number, north: number) =>
  [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ] as const;

const projections = {
  "EPSG:3857": "EPSG:3857",
  "EPSG:4326": "EPSG:4326",
  "EPSG:3413": "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs",
};
const red: Area = { name: "Red", fill: "red", stroke: "black", polygons: [[box(2, 2, 6, 6)]] };
const host: PluginHost<PolygonsContract> = {
  invalidate: () => {},
  layersChanged: () => {},
  send: () => {},
};

/** 100 × 100 pixels of plate carrée, so that a pixel is a tenth of a degree. */
const map = (west = 0, crs = "EPSG:4326"): RenderRequest => ({
  layer: "areas",
  crs,
  bbox: [west, 0, west + 10, 10],
  width: 100,
  height: 100,
  pixelRatio: 1,
});

async function start(source: string | readonly Area[]) {
  const plugin = new PolygonsPlugin(host, { name: "areas", source, projections });
  await plugin.init();
  const { signal } = new AbortController();
  return {
    plugin,
    stats: () => plugin.onRequest(),
    async draw(request = map()): Promise<readonly Drawn[]> {
      const image: unknown = await plugin.render(request, signal);
      return image instanceof FakeCanvas ? image.drawn : [];
    },
    ask: (i: number, j: number, request = map()) =>
      plugin.featureInfo({ ...request, infoFormat: "application/json", i, j, featureCount: 1 }),
  };
}

beforeEach(() => void vi.stubGlobal("OffscreenCanvas", FakeCanvas));
afterEach(() => void vi.unstubAllGlobals());

describe("the polygons plugin", () => {
  it("has one layer that can be queried, in each CRS that it has a definition of", async () => {
    const { plugin } = await start([red]);
    expect(plugin.layers()).toMatchObject([
      { name: "areas", queryable: true, crs: ["EPSG:3857", "EPSG:4326", "EPSG:3413"] },
    ]);
  });

  it("draws each polygon on its own, where the projection has it", async () => {
    const { draw } = await start([red, { ...red, name: "Blue", fill: "blue" }]);
    const drawn = await draw();
    expect(drawn).toMatchObject([
      { fill: "red", rule: "evenodd" },
      { fill: "blue", rule: "evenodd" },
    ]);
    const expected = box(20, 80, 60, 40);
    drawn[0]?.points.forEach(([x, y], i) => {
      expect(x).toBeCloseTo(expected[i]?.[0] ?? Number.NaN, 3);
      expect(y).toBeCloseTo(expected[i]?.[1] ?? Number.NaN, 3);
    });
  });

  it("gives areas without a color one of their own", async () => {
    const { polygons } = red;
    const { draw } = await start([
      { name: "one", polygons },
      { name: "two", polygons },
    ]);
    const [one, two] = await draw();
    expect(one?.fill).toBeTruthy();
    expect(one?.fill).not.toBe(two?.fill);
  });

  it("only draws what is in the image, or whose outline reaches into it", async () => {
    const { draw, stats } = await start([red]);
    expect(await draw(map(6.04))).toHaveLength(1);
    expect(await draw(map(6.2))).toHaveLength(0);
    expect(stats()).toMatchObject({ images: 2, drawn: 1, skipped: 1 });
  });

  it("has everything drawn again when it is told to, and leaves other messages alone", () => {
    const invalidate = vi.fn<PluginHost["invalidate"]>();
    const options = { name: "areas", source: [red], projections };
    const plugin = new PolygonsPlugin({ ...host, invalidate }, options);
    plugin.onMessage({ type: "kml:redraw" });
    expect(invalidate).not.toHaveBeenCalled();
    plugin.onMessage({ type: "polygons:redraw" });
    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ layer: "areas" });
  });

  it("says what it has", async () => {
    const { stats } = await start([
      red,
      { name: "Two", polygons: [red.polygons, red.polygons].flat() },
    ]);
    expect(stats()).toMatchObject({ areas: 2, polygons: 3, points: 15 });
  });

  it("says which area is at a pixel: the topmost, and none in a hole", async () => {
    const holed: Area = { name: "Holed", polygons: [[box(1, 1, 9, 9), box(3, 3, 5, 5)]] };
    const { ask } = await start([red, holed]);
    expect(await ask(15, 50)).toEqual({ name: "Holed" });
    expect(await ask(55, 50)).toEqual({ name: "Holed" });
    expect(await ask(40, 60)).toEqual({ name: "Red" });
    expect(await ask(5, 50)).toBeUndefined();
  });

  describe.each([
    [
      "170 to -170",
      [
        [170, 2],
        [-170, 2],
        [-170, 8],
        [170, 8],
        [170, 2],
      ],
    ],
    [
      "170 to 190",
      [
        [170, 2],
        [190, 2],
        [190, 8],
        [170, 8],
        [170, 2],
      ],
    ],
  ] as const)("a polygon across the 180° line, from %s", (_, ring) => {
    const areas: readonly Area[] = [{ name: "Across", polygons: [[ring]] }];

    it("is drawn as one on both sides, and nowhere else", async () => {
      const { draw } = await start(areas);
      const xs = async (west: number) =>
        (await draw(map(west))).map(({ points }) => points.map(([x]) => Math.round(x)));
      expect(await xs(170)).toEqual([[0, 200, 200, 0, 0]]);
      expect(await xs(-180)).toEqual([[-100, 100, 100, -100, -100]]);
      expect(await xs(0)).toEqual([]);
    });

    it("is found on both sides", async () => {
      const { ask } = await start(areas);
      expect(await ask(50, 50, map(170))).toEqual({ name: "Across" });
      expect(await ask(50, 50, map(-180))).toEqual({ name: "Across" });
      expect(await ask(50, 50, map(0))).toBeUndefined();
    });
  });

  it("projects once for each CRS, and keeps the two that were used last", async () => {
    const { draw, stats } = await start([red]);
    await Promise.all([draw(), draw(map(1)), draw(map(2))]);
    expect(stats()).toMatchObject({ projected: 1, kept: ["EPSG:4326"] });
    await draw(map(0, "EPSG:3857"));
    await draw();
    expect(stats()).toMatchObject({ projected: 2, kept: ["EPSG:3857", "EPSG:4326"] });
    await draw(map(0, "EPSG:3413"));
    expect(stats()).toMatchObject({ projected: 3, kept: ["EPSG:4326", "EPSG:3413"] });
    await draw(map(0, "EPSG:3857"));
    expect(stats()).toMatchObject({ projected: 4 });
  });

  it("does not draw for a map that nobody waits for any more", async () => {
    const { plugin, draw, stats } = await start([red]);
    const abort = new AbortController();
    const first = draw();
    const second = plugin.render(map(), abort.signal);
    abort.abort();
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    await first;
    expect(stats()).toMatchObject({ images: 1 });
  });

  it("can be stopped while it draws", async () => {
    const many = Array.from({ length: 20_000 }, () => red);
    const { plugin, stats } = await start(many);
    const abort = new AbortController();
    const { port1, port2 } = new MessageChannel();
    port2.addEventListener("message", () => abort.abort());
    port2.start();
    port1.postMessage("stop");
    vi.spyOn(performance, "now").mockImplementation(
      (
        (time) => () =>
          (time += 1)
      )(0),
    );
    await expect(plugin.render(map(), abort.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(stats()).toMatchObject({ images: 0 });
    port1.close();
    vi.restoreAllMocks();
  });

  it("loads the areas from a file", async () => {
    const packer = new PolygonPacker();
    packer.add(red);
    const file = new Blob([...encode(packer.finish())] as BlobPart[]);
    vi.stubGlobal("fetch", async () => new Response(file));
    const { stats, ask } = await start("/areas.bin");
    expect(stats()).toMatchObject({ areas: 1, points: 5 });
    expect(await ask(40, 60)).toEqual({ name: "Red" });
  });

  it("fails to start without its file, and says how to get it", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await expect(start("/areas.bin")).rejects.toThrow(/areas\.bin.*npm run data/);
  });

  it("fails to start when a server gives its page instead of the file", async () => {
    const headers = { "content-type": "text/html" };
    vi.stubGlobal("fetch", async () => new Response("<!doctype html>", { headers }));
    await expect(start("/areas.bin")).rejects.toThrow(/npm run data/);
  });
});
