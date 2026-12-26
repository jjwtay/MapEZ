/** Where faces in 3D are on the screen of a camera. */
import { CesiumWorkerMapi, type CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import { Cartesian3, Ellipsoid, EllipsoidalOccluder } from "cesium";
import type { Face, Place } from "./faces.js";

export type ScreenPoint = readonly [x: number, y: number];

/** A face as the camera sees it, in pixels of the page. */
export interface ViewedFace {
  readonly face: Face;
  /** How bright its color is, up to 1. */
  readonly light: number;
  readonly rings: readonly (readonly ScreenPoint[])[];
}

/** A face with its places in 3D, which are the same for every camera. */
interface Solid {
  readonly face: Face;
  readonly points: readonly Cartesian3[];
  readonly middle: Cartesian3;
  readonly light: number;
}

/** How far in front of the camera a face is cut, in meters. */
const NEAR = 1;
/** How often a cut is halved: to less than a meter for an edge of a thousand kilometers. */
const HALVINGS = 24;

/** The light on a face: all of it on a roof, and on a wall less, by where it looks. */
function lightOn([first, second, third]: readonly Cartesian3[]): number {
  if (first === undefined || second === undefined || third === undefined) {
    return 1;
  }
  const edge = Cartesian3.subtract(second, first, new Cartesian3());
  const other = Cartesian3.subtract(third, first, new Cartesian3());
  const normal = Cartesian3.cross(edge, other, new Cartesian3());
  const size = Cartesian3.magnitude(normal);
  if (size === 0) {
    return 1;
  }
  const up = Ellipsoid.WGS84.geodeticSurfaceNormal(first, new Cartesian3());
  const east = new Cartesian3(-first.y, first.x, 0);
  const along = (axis: Cartesian3): number =>
    Math.abs(Cartesian3.dot(normal, axis)) / (size * Cartesian3.magnitude(axis));
  return Math.max(along(up), 0.85 - 0.25 * along(east));
}

const pointOf = ([lng, lat, altitude]: Place): Cartesian3 =>
  Cartesian3.fromDegrees(lng, lat, altitude);

function solidOf(face: Face): Solid {
  const points = face.rings.flat().map(pointOf);
  const outline = points.slice(0, face.rings[0]?.length);
  const sum = outline.reduce((all, one) => Cartesian3.add(all, one, all), new Cartesian3());
  return {
    face,
    points,
    middle: Cartesian3.divideByScalar(sum, outline.length, sum),
    light: lightOn(outline),
  };
}

const between = (from: Place, to: Place, share: number): Place => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
  from[2] + (to[2] - from[2]) * share,
];

/** The place on an edge where it comes in front of the camera. */
function cut(behind: Place, front: Place, isInFront: (place: Place) => boolean): Place {
  let [low, high] = [0, 1];
  for (let step = 0; step < HALVINGS; step += 1) {
    const middle = (low + high) / 2;
    if (isInFront(between(behind, front, middle))) {
      high = middle;
    } else {
      low = middle;
    }
  }
  return between(behind, front, high);
}

/** The part of a ring that is in front of the camera. */
function clip(ring: readonly Place[], isInFront: (place: Place) => boolean): readonly Place[] {
  const sides = ring.map(isInFront);
  if (sides.every(Boolean)) {
    return ring;
  }
  return ring.flatMap((to, index) => {
    const before = (index + ring.length - 1) % ring.length;
    const from = ring[before] ?? to;
    if (sides[index] === sides[before]) {
      return sides[index] === true ? [to] : [];
    }
    return sides[index] === true ? [cut(from, to, isInFront), to] : [cut(to, from, isInFront)];
  });
}

export class Scene {
  readonly #solids: readonly Solid[];

  constructor(faces: readonly Face[]) {
    this.#solids = faces.map(solidOf);
  }

  /** The faces that the camera can see, the farthest first, so that the nearest is on top. */
  view(camera: CesiumWorkerViewport): readonly ViewedFace[] {
    const mapi = new CesiumWorkerMapi(camera);
    const position = Cartesian3.clone(camera.position as Cartesian3);
    const direction = Cartesian3.clone(camera.direction as Cartesian3);
    const start = Cartesian3.dot(position, direction);
    const isInFront = (point: Cartesian3): boolean =>
      Cartesian3.dot(point, direction) - start > NEAR;
    const horizon = new EllipsoidalOccluder(Ellipsoid.WGS84, position);
    return this.#solids
      .filter(({ points }) =>
        points.some((point) => isInFront(point) && horizon.isPointVisible(point)),
      )
      .map((solid) => ({ solid, far: Cartesian3.distanceSquared(solid.middle, position) }))
      .toSorted((one, other) => other.far - one.far)
      .map(({ solid: { face, light } }) => ({
        face,
        light,
        rings: face.rings
          .map((ring) =>
            clip(ring, (place) => isInFront(pointOf(place))).map(([lng, lat, alt]): ScreenPoint => {
              const { x, y } = mapi.latLngAltToContainerPoint({ lng, lat, alt });
              return [x, y];
            }),
          )
          .filter((ring) => ring.length > 2),
      }));
  }
}
