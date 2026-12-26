import { expect, it, vi } from "vitest";

// Bundlers cannot always load Cesium in a worker, so the package must work without it.
vi.mock("cesium", () => {
  throw new Error("cesium was imported");
});

it("does not load Cesium", async () => {
  const { CesiumWorkerMapi } = await import("../src/index.js");
  const mapi = new CesiumWorkerMapi({
    position: { x: 7_378_137, y: 0, z: 0 },
    direction: { x: -1, y: 0, z: 0 },
    up: { x: 0, y: 0, z: 1 },
    right: { x: 0, y: 1, z: 0 },
    fov: 1,
    near: 1,
    far: 1e8,
    width: 800,
    height: 400,
  });
  expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 })).toEqual({ x: 400, y: 200 });
});
