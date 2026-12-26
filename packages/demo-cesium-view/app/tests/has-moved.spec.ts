import type { CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import { expect, it } from "vitest";
import { hasMoved } from "../src/internal/has-moved.js";

const camera: CesiumWorkerViewport = {
  position: { x: 4_000_000, y: 1_000_000, z: 5_000_000 },
  direction: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: 0, z: 1 },
  right: { x: 0, y: -1, z: 0 },
  fov: 1,
  near: 0.1,
  far: 1e10,
  width: 800,
  height: 600,
};

it("does not take the noise of floating point for a movement", () => {
  const noise = { ...camera, direction: { x: 1 - 2e-15, y: 3e-15, z: 0 } };
  expect(hasMoved(camera, noise)).toBe(false);
});

it.each<Partial<CesiumWorkerViewport>>([
  { position: { x: 4_000_000.1, y: 1_000_000, z: 5_000_000 } },
  { direction: { x: 1, y: 0.0001, z: 0 } },
  { up: { x: 0, y: 0.0001, z: 1 } },
  { fov: 1.01 },
  { width: 801 },
])("knows a movement: %o", (change) => {
  expect(hasMoved(camera, { ...camera, ...change })).toBe(true);
});
