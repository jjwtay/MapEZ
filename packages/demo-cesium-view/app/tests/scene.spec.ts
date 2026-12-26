import { Cartesian3, Matrix4, Transforms } from "cesium";
import type { CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import { expect, it } from "vitest";
import type { Face, Place } from "../src/internal/faces.js";
import { Scene } from "../src/internal/scene.js";

/** A camera above a place that looks north, and `pitch` degrees up from the horizon. */
function cameraAt(lng: number, lat: number, height: number, pitch: number): CesiumWorkerViewport {
  const position = Cartesian3.fromDegrees(lng, lat, height);
  const frame = Transforms.eastNorthUpToFixedFrame(position);
  const turn = (x: number, y: number, z: number) =>
    Matrix4.multiplyByPointAsVector(frame, new Cartesian3(x, y, z), new Cartesian3());
  const angle = (pitch * Math.PI) / 180;
  return {
    position,
    direction: turn(0, Math.cos(angle), Math.sin(angle)),
    up: turn(0, -Math.sin(angle), Math.cos(angle)),
    right: turn(1, 0, 0),
    fov: Math.PI / 3,
    near: 0.1,
    far: 1e10,
    width: 800,
    height: 600,
  };
}

const RED = { red: 255, green: 0, blue: 0, alpha: 1 };
const face = (...ring: Place[]): Face => ({ rings: [ring], fill: RED, lineWidth: 1 });
const square = (lng: number, lat: number, size: number, altitude: number): Face =>
  face(
    [lng - size, lat - size, altitude],
    [lng + size, lat - size, altitude],
    [lng + size, lat + size, altitude],
    [lng - size, lat + size, altitude],
  );

it("puts what the camera looks at in the middle of the screen, and what is higher above it", () => {
  const camera = cameraAt(10, 50, 1000, 0);
  const [near] = new Scene([square(10, 50.1, 0.0001, 1000)]).view(camera);
  const [x, y] = near?.rings[0]?.[0] ?? [];
  expect(x).toBeCloseTo(400, 0);
  // The earth curves away by some ten meters.
  expect(Math.abs((y ?? 0) - 300)).toBeLessThan(2);
  const [high] = new Scene([square(10, 50.1, 0.0001, 3000)]).view(camera);
  expect(high?.rings[0]?.[0]?.[1]).toBeLessThan(290);
});

it("gives the faces from the farthest to the nearest", () => {
  const faces = [50.1, 50.3, 50.2].map((lat) => square(10, lat, 0.001, 0));
  const views = new Scene(faces).view(cameraAt(10, 50, 1000, 0));
  expect(views.map(({ face: { rings } }) => rings[0]?.[0]?.[1].toFixed(3))).toEqual([
    "50.299",
    "50.199",
    "50.099",
  ]);
});

it("leaves out what is behind the camera, or behind the horizon", () => {
  const camera = cameraAt(10, 50, 1000, 0);
  expect(new Scene([square(10, 49.9, 0.001, 0)]).view(camera)).toEqual([]);
  expect(new Scene([square(10, 60, 0.1, 0)]).view(camera)).toEqual([]);
  // As high as this, it is above the horizon.
  expect(new Scene([square(10, 60, 0.1, 200_000)]).view(camera)).toHaveLength(1);
});

it("cuts a face that is partly behind the camera", () => {
  const camera = cameraAt(10, 50, 1000, 0);
  const [view] = new Scene([square(10, 50, 0.1, 0)]).view(camera);
  const points = view?.rings[0] ?? [];
  expect(points).toHaveLength(4);
  expect(points.flat().every(Number.isFinite)).toBe(true);
  // All of it is on the ground, which is in the lower half of the screen.
  expect(points.every(([, y]) => y > 300)).toBe(true);
});

/** A wall from one place to another beside it. */
const wall = (lng: number, lat: number) =>
  face([10, 50.1, 0], [10 + lng, 50.1 + lat, 0], [10 + lng, 50.1 + lat, 100], [10, 50.1, 100]);

it("gives walls less light than roofs, by their direction, so that they can be told apart", () => {
  const faces = [square(10, 50.1, 0.001, 100), wall(0.001, 0), wall(0, 0.001)];
  const lights = new Map(
    new Scene(faces).view(cameraAt(10, 50, 1000, 0)).map((one) => [one.face, one.light]),
  );
  const [roof = 0, south = 0, east = 0] = faces.map((one) => lights.get(one));
  expect(roof).toBeCloseTo(1, 2);
  expect(south).toBeLessThan(0.9);
  expect(east).toBeLessThan(south);
});
