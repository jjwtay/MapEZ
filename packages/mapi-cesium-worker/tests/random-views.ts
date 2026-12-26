import type { LatLngAlt } from "@mapez/mapi";
import { Cartesian3, Ellipsoid, HeadingPitchRoll, Matrix3, Transforms } from "cesium";
import type { CesiumWorkerViewport, Vector3 } from "../src/index.js";

export type FullLatLngAlt = Required<LatLngAlt>;

/** The same numbers from 0 to 1 in every run. */
export function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

const plain = ({ x, y, z }: Vector3): Vector3 => ({ x, y, z });

/** A place anywhere, from below sea level to the height of a satellite. */
export const randomPlace = (random: () => number): FullLatLngAlt => ({
  lat: random() * 180 - 90,
  lng: random() * 360 - 180,
  alt: random() < 0.3 ? 0 : 10 ** (random() * 7) - 100,
});

/** A camera above a place, which looks anywhere. */
export function randomView(
  random: () => number,
  ellipsoid: Ellipsoid = Ellipsoid.WGS84,
): CesiumWorkerViewport {
  const { lat, lng } = randomPlace(random);
  const position = Cartesian3.fromDegrees(lng, lat, 10 + 10 ** (random() * 7), ellipsoid);
  const turn = new HeadingPitchRoll(random() * 6, random() * 3 - 1.5, random() * 6);
  const axes = Matrix3.fromQuaternion(
    Transforms.headingPitchRollQuaternion(position, turn, ellipsoid),
  );
  const axis = (index: number): Vector3 => plain(Matrix3.getColumn(axes, index, new Cartesian3()));
  const { x, y, z } = axis(1);
  return {
    position: plain(position),
    direction: axis(0),
    right: { x: -x, y: -y, z: -z },
    up: axis(2),
    fov: 0.2 + random() * 2,
    near: 0.1,
    far: 1e10,
    width: 100 + Math.round(random() * 2000),
    height: 100 + Math.round(random() * 2000),
  };
}
