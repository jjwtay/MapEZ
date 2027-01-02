import type { Ellipsoid } from "cesium";
import type { Line } from "./ground.js";
import type { Sight } from "./sight.js";
import { follow, type Plane, type Track } from "./tracks.js";

type Vector = readonly [x: number, y: number, z: number];

const dot = ([a, b, c]: Vector, [x, y, z]: Vector): number => a * x + b * y + c * z;
const plus = ([a, b, c]: Vector, [x, y, z]: Vector, times = 1): Vector => [
  a + x * times,
  b + y * times,
  c + z * times,
];
const crossOf = ([a, b, c]: Vector, [x, y, z]: Vector): Vector => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
const unitOf = (vector: Vector): Vector | undefined => {
  const length = Math.sqrt(dot(vector, vector));
  return length < 1e-12 ? undefined : plus([0, 0, 0], vector, 1 / length);
};

/** The places of the horizon are closer to each other than this, as the cosine of 3 degrees. */
const CLOSE = Math.cos(Math.PI / 60);

/** Whether a place is in a ring, as on a flat map. */
function isIn(ring: Line, { lng, lat }: { readonly lng: number; readonly lat: number }): boolean {
  let result = false;
  let [lastLng, lastLat] = ring.at(-1) ?? [0, 0];
  for (const [nextLng, nextLat] of ring) {
    if (
      nextLat > lat !== lastLat > lat &&
      lng < ((lastLng - nextLng) * (lat - nextLat)) / (lastLat - nextLat) + nextLng
    ) {
      result = !result;
    }
    [lastLng, lastLat] = [nextLng, nextLat];
  }
  return result;
}

/** Whether a ring is turned to the left, as on a flat map. */
const isLeft = (ring: Line): boolean =>
  ring.reduce((sum, [lng, lat], index) => {
    const [lastLng, lastLat] = ring.at(index - 1) ?? [lng, lat];
    return sum + lastLng * lat - lng * lastLat;
  }, 0) > 0;

/** The same for a ring that goes on beyond 180 degrees. */
const isInWorld = (ring: Line, { lng, lat }: { readonly lng: number; readonly lat: number }) =>
  [0, 360, -360].some((turn) => isIn(ring, { lng: lng + turn, lat }));

/**
 * Where a globe ends for a camera.
 *
 * It is calculated in a space where the globe is a ball with the radius 1. What is in front of a plane
 * is seen there, and the horizon is the circle that the plane cuts out of the ball.
 */
export class Horizon {
  /** What is in front of it is seen. */
  readonly plane: Plane;
  readonly #radii: Vector;
  /** Where the camera is from the middle of the ball. */
  readonly #toCamera: Vector;
  /** The middle of the circle, and its radius. */
  readonly #center: Vector;
  readonly #radius: number;

  /**
   * @param lowest - The height of the lowest ground around, in meters, if that is below 0.
   */
  constructor({ eye, ahead, isParallel }: Sight, { radii }: Ellipsoid, lowest: number) {
    this.#radii = [radii.x + lowest, radii.y + lowest, radii.z + lowest];
    const [a, b, c] = this.#radii;
    // A camera that is nowhere sees a half of the ball.
    const camera: Vector = isParallel
      ? [-ahead.x / a, -ahead.y / b, -ahead.z / c]
      : [eye.x / a, eye.y / b, eye.z / c];
    const limit = isParallel ? 0 : 1;
    const squared = dot(camera, camera);
    this.plane = [camera[0] / a, camera[1] / b, camera[2] / c, -limit];
    this.#toCamera = unitOf(camera) ?? [0, 0, 1];
    this.#center = plus([0, 0, 0], camera, limit / squared);
    this.#radius = Math.sqrt(Math.max(0, 1 - limit / squared));
  }

  /** The place that is below the camera. */
  get #below(): { readonly lng: number; readonly lat: number } {
    const [x, y, z] = this.#toCamera;
    const [a, b, c] = this.#radii;
    const [east, north, up] = [x / a, y / b, z / c];
    const degrees = 180 / Math.PI;
    return {
      lng: Math.atan2(north, east) * degrees,
      lat: Math.atan2(up, Math.hypot(east, north)) * degrees,
    };
  }

  /** Whether a track is turned to the left, as the camera sees it. */
  #isLeft(track: Track): boolean {
    const [x, y, z] = this.#toCamera;
    const [a, b, c] = this.#radii;
    const placeAt = (index: number): Vector => [
      ((track[index] ?? 0) - (track[0] ?? 0)) / a,
      ((track[index + 1] ?? 0) - (track[1] ?? 0)) / b,
      ((track[index + 2] ?? 0) - (track[2] ?? 0)) / c,
    ];
    let sum = 0;
    let last = placeAt(0);
    for (let index = 3; index < track.length; index += 3) {
      const next = placeAt(index);
      sum += dot([x, y, z], crossOf(last, next));
      last = next;
    }
    return sum > 0;
  }

  /** The direction from the middle of the circle to a place. */
  #directionOf(x: number, y: number, z: number): Vector | undefined {
    const [a, b, c] = this.#radii;
    const place: Vector = [x / a, y / b, z / c];
    return unitOf(plus(place, this.#toCamera, -dot(place, this.#toCamera)));
  }

  #add(direction: Vector, ring: number[]): void {
    const [x, y, z] = plus(this.#center, direction, this.#radius);
    const [a, b, c] = this.#radii;
    ring.push(x * a, y * b, z * c);
  }

  /** Goes along the horizon, the shorter way, up to the second place. */
  #goAlong(from: Vector, to: Vector, ring: number[]): void {
    if (dot(from, to) < CLOSE) {
      const middle = unitOf(plus(from, to)) ?? crossOf(this.#toCamera, from);
      this.#goAlong(from, middle, ring);
      this.#goAlong(middle, to, ring);
    } else {
      this.#add(to, ring);
    }
  }

  /** All of the horizon. */
  #circle(): Track {
    const ring: number[] = [];
    const start = this.#directionOf(...this.#aside());
    if (start) {
      const back = plus([0, 0, 0], start, -1);
      this.#add(start, ring);
      // Both halves are turned to the same side.
      this.#goAlong(start, back, ring);
      this.#goAlong(back, start, ring);
    }
    return ring;
  }

  /** A place that is not in line with the camera. */
  #aside(): Vector {
    const [x, , z] = this.#toCamera;
    const [a, , c] = this.#radii;
    return Math.abs(z) < 0.5 ? [0, 0, c] : [Math.abs(x) < 0.5 ? a : 0, a, 0];
  }

  /**
   * What is seen of an area whose ring is not all in sight, as rings. Where the ring is beyond the
   * horizon, they run along it.
   *
   * @param ring - The ring in degrees.
   * @param track - The same in the scene, with at least one corner that is hidden.
   * @param isHidden - Whether all corners are.
   */
  ringsOf(ring: Line, track: Track, isHidden: boolean): readonly Track[] {
    if (isHidden) {
      return isInWorld(ring, this.#below) ? [this.#circle()] : [];
    }
    const seen: number[] = [];
    let last: Vector | undefined;
    const goTo = (x: number, y: number, z: number): void => {
      const next = this.#directionOf(x, y, z) ?? last;
      if (next && last) {
        this.#goAlong(last, next, seen);
      } else if (next) {
        this.#add(next, seen);
      }
      last = next;
    };
    follow(track, this.plane, {
      before: (x, y, z) => {
        seen.push(x, y, z);
        last = undefined;
      },
      behind: goTo,
      through: goTo,
    });
    // The area is on the same side of both. When the ring goes along the horizon around what is not in
    // the area, this is the rest of the globe.
    return isLeft(ring) === this.#isLeft(seen) ? [seen] : [seen, this.#circle()];
  }
}
