import {
  Cartesian3,
  Cartesian4,
  Ellipsoid,
  EllipsoidalOccluder,
  Matrix4,
  PerspectiveFrustum,
} from "cesium";
import { describe, expect, it } from "vitest";
import { CesiumWorkerMapi, preparePoints, type CesiumWorkerViewport } from "../src/index.js";
import { randomNumbers, randomPlace, randomView, type FullLatLngAlt } from "./random-views.js";

const VIEWS = 200;
const PLACES = 50;

const toCartesian = ({ x, y, z }: { x: number; y: number; z: number }): Cartesian3 =>
  new Cartesian3(x, y, z);

const worldOf = ({ lng, lat, alt }: FullLatLngAlt, ellipsoid: Ellipsoid): Cartesian3 =>
  Cartesian3.fromDegrees(lng, lat, alt, ellipsoid);

/** Where Cesium itself has a place, in clip coordinates. */
function clipOf(view: CesiumWorkerViewport, world: Cartesian3): Cartesian4 {
  const { fov, near, far, width, height } = view;
  const frustum = new PerspectiveFrustum({ fov, near, far, aspectRatio: width / height });
  const matrix = Matrix4.computeView(
    toCartesian(view.position),
    toCartesian(view.direction),
    toCartesian(view.up),
    toCartesian(view.right),
    new Matrix4(),
  );
  Matrix4.multiply(frustum.projectionMatrix, matrix, matrix);
  return Matrix4.multiplyByVector(
    matrix,
    new Cartesian4(world.x, world.y, world.z, 1),
    new Cartesian4(),
  );
}

describe.each([
  ["WGS 84", Ellipsoid.WGS84, undefined],
  ["another ellipsoid", new Ellipsoid(3_396_190, 3_390_000, 3_376_200), "radii"],
])("on %s, the same as Cesium", (_, ellipsoid, option) => {
  const options = option === undefined ? {} : { ellipsoid: ellipsoid.radii };
  const random = randomNumbers(7);
  const cases = Array.from({ length: VIEWS }, () => ({
    view: randomView(random, ellipsoid),
    places: Array.from({ length: PLACES }, () => randomPlace(random)),
  }));

  it("has the pixels, and NaN behind the camera", () => {
    let seen = 0;
    for (const { view, places } of cases) {
      const mapi = new CesiumWorkerMapi(view, options);
      for (const place of places) {
        const clip = clipOf(view, worldOf(place, ellipsoid));
        const isInFront = clip.w > 0;
        seen += isInFront ? 1 : 0;
        const { x, y } = mapi.latLngAltToContainerPoint(place);
        const wanted = [
          ((clip.x / clip.w + 1) / 2) * view.width,
          ((1 - clip.y / clip.w) / 2) * view.height,
        ];
        // Far from the screen the numbers are large, so compare their share.
        const errors = [x, y].map(
          (value, index) =>
            Math.abs(value - (wanted[index] ?? 0)) / Math.max(1, Math.abs(wanted[index] ?? 0)),
        );
        expect(errors.map((error) => error < 1e-6)).toEqual([isInFront, isInFront]);
        expect([x, y].map(Number.isNaN)).toEqual([!isInFront, !isInFront]);
      }
    }
    expect(seen).toBeGreaterThan(1000);
  });

  it("has the distance in front of the camera", () => {
    for (const { view, places } of cases) {
      const mapi = new CesiumWorkerMapi(view, options);
      for (const place of places) {
        const depth = clipOf(view, worldOf(place, ellipsoid)).w;
        expect(Math.abs(mapi.depthOf(place) - depth)).toBeLessThan(1e-6);
      }
    }
  });

  it("knows what is beyond the horizon", () => {
    let hidden = 0;
    for (const { view, places } of cases) {
      const mapi = new CesiumWorkerMapi(view, options);
      const occluder = new EllipsoidalOccluder(ellipsoid, toCartesian(view.position));
      for (const place of places) {
        const isHidden = !occluder.isPointVisible(worldOf(place, ellipsoid));
        hidden += isHidden ? 1 : 0;
        expect(mapi.isBeyondHorizon(place)).toBe(isHidden);
      }
    }
    expect(hidden).toBeGreaterThan(1000);
    expect(hidden).toBeLessThan(VIEWS * PLACES - 500);
  });

  it("has the same places in the world for prepared points", () => {
    const places = cases.flatMap((one) => one.places);
    const points = preparePoints(
      places.flatMap(({ lng, lat, alt }) => [lng, lat, alt]),
      options,
    );
    for (const [index, place] of places.entries()) {
      const { x, y, z } = worldOf(place, ellipsoid);
      const [px = 0, py = 0, pz = 0] = points.subarray(index * 3);
      expect(Math.hypot(px - x, py - y, pz - z)).toBeLessThan(1e-7);
    }
  });
});
