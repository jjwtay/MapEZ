import type { OutdatedArea, PluginHost } from "@wms-ts/worker/plugin";
import { beforeEach, describe, expect, it, vi } from "vitest";
import reportsPlugin, { type Report, type ReportsContract } from "../src/index.js";

type Drawn = readonly [color: string, x: number, y: number, width: number, height: number];

/** Stands in for the canvas of a worker, and notes the squares. */
class FakeCanvas {
  readonly squares: Drawn[] = [];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  getContext() {
    const { squares } = this;
    return {
      fillStyle: "",
      fillRect(x: number, y: number, width: number, height: number) {
        // Web mercator is not exact to the last digit.
        const [left, top] = [x, y].map((side) => Number(side.toFixed(3)));
        squares.push([this.fillStyle, left ?? 0, top ?? 0, width, height]);
      },
    };
  }
}

const red: Report = { lat: 0, lng: 0, color: "#ff0000", timestamp: 1 };
const blue: Report = { lat: 0, lng: 0, color: "#0000ff", timestamp: 2 };

/** 100 × 100 pixels of `scale` meters, with 0, 0 in the middle. */
const map = (scale = 1, pixelRatio = 1) => ({
  layer: "reports",
  crs: "EPSG:3857",
  bbox: [-50 * scale, -50 * scale, 50 * scale, 50 * scale] as const,
  width: 100 * pixelRatio,
  height: 100 * pixelRatio,
  pixelRatio,
});

async function start() {
  const invalidate = vi.fn<(area: OutdatedArea) => void>();
  const host: PluginHost<ReportsContract> = { invalidate, layersChanged: () => {}, send: () => {} };
  const plugin = await reportsPlugin(host, { name: "reports" });
  const { signal } = new AbortController();
  return {
    plugin,
    invalidate,
    send: (message: ReportsContract["messages"]) => plugin.onMessage?.(message),
    async draw(request: ReturnType<typeof map> = map()) {
      const image: unknown = await plugin.render(request, signal);
      return image instanceof FakeCanvas ? image.squares : [];
    },
    ask: (i: number, j: number, request: ReturnType<typeof map> = map()) =>
      plugin.featureInfo?.(
        { ...request, infoFormat: "application/json", i, j, featureCount: 1 },
        signal,
      ),
  };
}

beforeEach(() => {
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
  return () => vi.unstubAllGlobals();
});

describe("the reports plugin", () => {
  it("has one layer that can be queried, with the name of the options", async () => {
    const { plugin } = await start();
    expect(plugin.layers()).toMatchObject([
      { Name: "reports", queryable: true, CRS: ["EPSG:3857"] },
    ]);
  });

  it("draws each report as a square of 10 × 10 pixels in its color, the newest on top", async () => {
    const { send, draw } = await start();
    await send({ type: "reports:add", report: red });
    await send({ type: "reports:add", report: blue });
    expect(await draw()).toEqual([
      ["#ff0000", 45, 45, 10, 10],
      ["#0000ff", 45, 45, 10, 10],
    ]);
  });

  it("draws squares of the same size at every scale, and larger on a dense screen", async () => {
    const { send, draw } = await start();
    await send({ type: "reports:add", report: red });
    expect(await draw(map(1000))).toEqual([["#ff0000", 45, 45, 10, 10]]);
    expect(await draw(map(1, 2))).toEqual([["#ff0000", 90, 90, 20, 20]]);
  });

  it("puts the latitude where web mercator has it", async () => {
    const { send, draw } = await start();
    await send({ type: "reports:add", report: { ...red, lat: 45, lng: 90 } });
    // 45° north is at 5621521.486 m, and 90° east at 10018754.171 m.
    const [square] = await draw({
      ...map(),
      bbox: [10018704.171, 5621471.486, 10018804.171, 5621571.486],
    });
    expect(square?.[1]).toBeCloseTo(45, 2);
    expect(square?.[2]).toBeCloseTo(45, 2);
  });

  it("draws the part of a square that reaches in from outside, and nothing further away", async () => {
    const { send, draw } = await start();
    await send({ type: "reports:add", report: red });
    expect(await draw({ ...map(), bbox: [4, -50, 104, 50] })).toHaveLength(1);
    expect(await draw({ ...map(), bbox: [6, -50, 106, 50] })).toHaveLength(0);
  });

  it("gives the data of the newest report whose square the pixel is in", async () => {
    const { send, ask } = await start();
    await send({ type: "reports:add", report: red });
    expect(await ask(45, 54)).toEqual(red);
    expect(await ask(44, 50)).toBeUndefined();
    expect(await ask(50, 55)).toBeUndefined();
    await send({ type: "reports:add", report: blue });
    expect(await ask(50, 50)).toEqual(blue);
  });

  it("invalidates the area of a new square, at the largest scale that it has drawn", async () => {
    const { send, draw, invalidate } = await start();
    await draw(map(100));
    await draw(map(1, 2));
    await send({ type: "reports:add", report: red });
    expect(invalidate).toHaveBeenCalledOnce();
    const area = invalidate.mock.lastCall?.[0];
    expect(area).toMatchObject({ layer: "reports", crs: "EPSG:3857" });
    [-500, -500, 500, 500].forEach((side, index) =>
      expect(area?.bbox?.[index]).toBeCloseTo(side, 3),
    );
  });

  it("adds many reports at once, and invalidates the area of all of them once", async () => {
    const { send, draw, invalidate } = await start();
    await draw();
    const east: Report = { ...blue, lng: 0.0001 };
    await send({ type: "reports:add-many", reports: [red, east] });
    expect(await draw()).toHaveLength(2);
    expect(invalidate).toHaveBeenCalledOnce();
    const area = invalidate.mock.lastCall?.[0];
    // 0.0001° are 11.132 m at the equator.
    [-5, -5, 16.132, 5].forEach((side, index) => expect(area?.bbox?.[index]).toBeCloseTo(side, 2));
  });

  it("invalidates nothing for no reports", async () => {
    const { send, invalidate } = await start();
    await send({ type: "reports:add-many", reports: [] });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("forgets all reports when it is told to clear, and invalidates the layer", async () => {
    const { send, draw, ask, invalidate } = await start();
    await send({ type: "reports:add", report: red });
    await send({ type: "reports:clear" });
    expect(invalidate).toHaveBeenLastCalledWith({ layer: "reports" });
    expect(await draw()).toEqual([]);
    expect(await ask(50, 50)).toBeUndefined();
  });

  it("leaves messages to other plugins alone", async () => {
    const { plugin, invalidate } = await start();
    await plugin.onMessage?.({ type: "kml:clear" });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
