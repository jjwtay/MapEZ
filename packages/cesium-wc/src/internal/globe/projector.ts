import type { GeometryPosition } from "@mapez/client-core";
import type { LineProjector, PixelArea, PixelPath } from "@mapez/feature-canvas";
import { Cartesian3 } from "cesium";
import type { Ground, Line } from "./ground.js";
import type { Heights } from "./heights.js";
import { Horizon } from "./horizon.js";
import { addPixel, edgesOf, pixelAt, type Sight } from "./sight.js";
import { countBefore, linesBefore, type Plane, ringBefore, sideOf, type Track } from "./tracks.js";

const RADIANS = Math.PI / 180;
/** How far a divided edge can be from where it belongs, in pixels. */
const EXACT = 0.5;
/** An edge is not divided into more than 2 to the power of this. */
const MAX_DIVISIONS = 12;
/** How far beyond the canvas corners are measured, as a part of it, since an edge goes there. */
const AROUND = 0.5;

/** Where a corner is in degrees, how high, and in the scene. */
interface Corner {
  readonly lng: number;
  readonly lat: number;
  readonly height: number;
  readonly place: Cartesian3;
}

/** What is known of the ground for a drawing. */
export interface KnownGround {
  readonly ground: Ground;
  /** The heights, unless it has none. */
  readonly heights?: Heights | undefined;
  /** How high it is below the camera. It is taken for where that is not known. */
  readonly base: number;
}

/** Says where lines on the ground are on the canvas, for what the camera of a scene sees. */
export class GroundProjector implements LineProjector {
  readonly #sight: Sight;
  readonly #ground: Ground;
  readonly #heights: Heights | undefined;
  readonly #base: number;
  readonly #horizon: Horizon | undefined;
  /** What is in front of it can have a pixel. */
  readonly #front: Plane;
  /** What corners have to be in front of, to be measured. */
  readonly #around: readonly Plane[];
  /** How far to the side the world is shown, which a flat map does twice at its end. */
  readonly #sides: readonly number[];
  /** The distance from the camera to the ground below. */
  readonly #above: number;
  /** An edge that is not longer than this lies on the ground. It is the square of its length in degrees. */
  readonly #short: number;

  constructor(sight: Sight, { ground, heights, base }: KnownGround) {
    this.#sight = sight;
    this.#ground = ground;
    this.#heights = heights;
    this.#base = base;
    this.#above = Math.max(1, sight.place.height - base);
    this.#horizon = ground.isRound ? horizonOf(sight, ground, base) : undefined;
    this.#front = frontOf(sight, this.#above);
    this.#around = heights ? edgesOf(sight, AROUND) : [];
    this.#sides = sidesOf(sight, ground);
    this.#short = ground.isRound
      ? (8 * EXACT * pixelAt(sight, this.#above)) / (ground.ellipsoid.maximumRadius * RADIANS ** 2)
      : Infinity;
  }

  /** Whether it draws on ground that is not flat. */
  get hasHeights(): boolean {
    return this.#heights !== undefined;
  }

  // Places in the scene ------------------------------------------------------

  /** The corners of a line in the scene, on the ground. */
  #corners(line: Line): Track {
    const { track: flat } = this.#ground.cornersOf(line);
    if (!this.#heights && this.#base === 0) {
      return flat;
    }
    const known = this.#heights?.lastOf(line);
    const result: number[] = [];
    let last = this.#base;
    for (let index = 0; index < line.length; index += 1) {
      const at = index * 3;
      const [x = 0, y = 0, z = 0] = [flat[at], flat[at + 1], flat[at + 2]];
      if (this.#heights && this.#isAround(x, y, z, last)) {
        this.#heights.measure(line, index);
      }
      const height = known?.[index] ?? Number.NaN;
      last = Number.isNaN(height) ? last : height;
      this.#raise(x, y, z, last, result);
    }
    return result;
  }

  /** Adds a place that is above one without a height. */
  #raise(x: number, y: number, z: number, height: number, to: number[]): void {
    if (!this.#ground.isRound) {
      to.push(x + height, y, z);
      return;
    }
    const { oneOverRadiiSquared: one } = this.#ground.ellipsoid;
    const [a, b, c] = [x * one.x, y * one.y, z * one.z];
    const part = height / Math.sqrt(a * a + b * b + c * c);
    to.push(x + a * part, y + b * part, z + c * part);
  }

  /** Whether a corner is on the canvas, or close to it. */
  #isAround(x: number, y: number, z: number, height: number): boolean {
    const raised: number[] = [];
    this.#raise(x, y, z, height, raised);
    const [a = 0, b = 0, c = 0] = raised;
    return (
      (!this.#horizon || sideOf(this.#horizon.plane, a, b, c) >= 0) &&
      this.#sides.some((side) => this.#around.every((plane) => sideOf(plane, a, b + side, c) >= 0))
    );
  }

  /** The same with more corners where the ground is so round that an edge would not lie on it. */
  #divided(line: Line, corners: Track): Track {
    if (this.#isShort(line)) {
      return corners;
    }
    const result: number[] = [];
    for (let index = 0; index < line.length; index += 1) {
      const at = index * 3;
      const [x = 0, y = 0, z = 0] = [corners[at], corners[at + 1], corners[at + 2]];
      const [lng = 0, lat = 0] = line[index] ?? [];
      const [lastLng = lng, lastLat = lat] = line[index - 1] ?? [];
      if ((lng - lastLng) ** 2 + (lat - lastLat) ** 2 > this.#short) {
        const from = new Cartesian3(corners[at - 3], corners[at - 2], corners[at - 1]);
        this.#divide(
          { lng: lastLng, lat: lastLat, height: this.#heightAt(from), place: from },
          {
            lng,
            lat,
            height: this.#heightAt(new Cartesian3(x, y, z)),
            place: new Cartesian3(x, y, z),
          },
          MAX_DIVISIONS,
          result,
        );
      }
      result.push(x, y, z);
    }
    return result;
  }

  #isShort(line: Line): boolean {
    return this.#ground.cornersOf(line).longest <= this.#short;
  }

  #heightAt(place: Cartesian3): number {
    return this.#heights
      ? (this.#ground.ellipsoid.cartesianToCartographic(place)?.height ?? this.#base)
      : this.#base;
  }

  /** Adds corners between two others. */
  #divide(from: Corner, to: Corner, divisions: number, result: number[]): void {
    const { maximumRadius } = this.#ground.ellipsoid;
    const isAcross = from.lat > 0 !== to.lat > 0;
    const widest = isAcross ? 0 : Math.min(Math.abs(from.lat), Math.abs(to.lat));
    const narrow = Math.cos(widest * RADIANS);
    const north = (to.lat - from.lat) * RADIANS;
    const east = (to.lng - from.lng) * RADIANS;
    const length = maximumRadius * Math.hypot(north, east * narrow);
    const off = (maximumRadius * (north * north + east * east * narrow)) / 8;
    const lng = (from.lng + to.lng) / 2;
    const lat = (from.lat + to.lat) / 2;
    const height = (from.height + to.height) / 2;
    const place = this.#ground.placeOf(lng, lat, height, new Cartesian3());
    const distance = Cartesian3.distance(place, this.#sight.eye) - length / 2;
    if (divisions === 0 || off <= EXACT * pixelAt(this.#sight, Math.max(this.#above, distance))) {
      return;
    }
    const middle = { lng, lat, height, place };
    this.#divide(from, middle, divisions - 1, result);
    result.push(place.x, place.y, place.z);
    this.#divide(middle, to, divisions - 1, result);
  }

  // Pixels -------------------------------------------------------------------

  /** The pixels of a track that is in front of the camera, for each time that the map shows it. */
  #pixelsOf(track: Track): readonly PixelPath[] {
    return this.#sides.map((side) => {
      const pixels: number[] = [];
      for (let index = 0; index < track.length; index += 3) {
        addPixel(
          this.#sight,
          track[index] ?? 0,
          (track[index + 1] ?? 0) + side,
          track[index + 2] ?? 0,
          pixels,
        );
      }
      return pixels;
    });
  }

  /**
   * The pixels of a line that is all in sight and has only short edges, or `undefined` for another one.
   * Most are like that, and this is fast.
   */
  #pixelsAtOnce(line: Line, track: Track): PixelPath | undefined {
    if (this.#sides.length > 1 || !this.#isShort(line)) {
      return undefined;
    }
    const { across, down, depth } = this.#sight;
    const [a, b, c, constant] = this.#horizon?.plane ?? [0, 0, 0, 0];
    const [d, e, f, near] = this.#front;
    const pixels: number[] = [];
    for (let index = 0; index < track.length; index += 3) {
      const x = track[index] ?? 0;
      const y = track[index + 1] ?? 0;
      const z = track[index + 2] ?? 0;
      if (a * x + b * y + c * z + constant < 0 || d * x + e * y + f * z + near < 0) {
        return undefined;
      }
      const far = depth[0] * x + depth[1] * y + depth[2] * z + depth[3];
      pixels.push(
        (across[0] * x + across[1] * y + across[2] * z + across[3]) / far,
        (down[0] * x + down[1] * y + down[2] * z + down[3]) / far,
      );
    }
    return pixels;
  }

  /** What of lines is in front of the camera. */
  #linesInFront(lines: readonly Track[]): readonly PixelPath[] {
    return lines
      .flatMap((line) => linesBefore(line, this.#front))
      .flatMap((line) => this.#pixelsOf(line));
  }

  pointsOf(points: readonly GeometryPosition[]): PixelPath {
    const corners = this.#corners(points);
    const seen: number[] = [];
    for (let index = 0; index < corners.length; index += 3) {
      const [x = 0, y = 0, z = 0] = [corners[index], corners[index + 1], corners[index + 2]];
      const planes = this.#horizon ? [this.#horizon.plane, this.#front] : [this.#front];
      if (planes.every((plane) => sideOf(plane, x, y, z) >= 0)) {
        seen.push(x, y, z);
      }
    }
    return this.#pixelsOf(seen).flat();
  }

  linesOf(line: readonly GeometryPosition[]): readonly PixelPath[] {
    const corners = this.#corners(line);
    const pixels = this.#pixelsAtOnce(line, corners);
    if (pixels) {
      return [pixels];
    }
    const track = this.#divided(line, corners);
    return this.#linesInFront(this.#horizon ? linesBefore(track, this.#horizon.plane) : [track]);
  }

  areasOf(ring: readonly GeometryPosition[]): PixelArea {
    const corners = this.#corners(ring);
    const pixels = this.#pixelsAtOnce(ring, corners);
    if (pixels) {
      return { rings: [pixels] };
    }
    const track = this.#divided(ring, corners);
    const count = track.length / 3;
    const before = this.#horizon ? countBefore(track, this.#horizon.plane) : count;
    if (before === count && countBefore(track, this.#front) === count) {
      return { rings: this.#pixelsOf(track) };
    }
    const isAllSeen = !this.#horizon || before === count;
    const rings = isAllSeen ? [track] : (this.#horizon?.ringsOf(ring, track, before === 0) ?? []);
    const lines = isAllSeen ? [track] : linesBefore(track, this.#horizon?.plane ?? this.#front);
    return {
      rings: rings.flatMap((one) => this.#pixelsOf(ringBefore(one, this.#front))),
      edges: this.#linesInFront(lines),
    };
  }
}

/** What a place has to be in front of to have a pixel: a plane a bit ahead of the camera. */
function frontOf({ ahead, eye, depth, isParallel }: Sight, above: number): Plane {
  if (isParallel) {
    return [ahead.x, ahead.y, ahead.z, -Cartesian3.dot(ahead, eye)];
  }
  const [x, y, z, constant] = depth;
  return [x, y, z, constant - Math.max(0.1, above / 100)];
}

/** Where a globe ends for the camera. */
export function horizonOf(sight: Sight, { ellipsoid }: Ground, base: number): Horizon {
  // The camera is always above the ground, also where that is lower than the ellipsoid.
  return new Horizon(sight, ellipsoid, Math.min(0, base, sight.place.height - 1));
}

/** How far to the side a scene shows the world, in the coordinates of the scene. */
export function sidesOf(
  { eye, width, height, pixel }: Sight,
  { repeat }: Ground,
): readonly number[] {
  // CesiumJS has the map again on the side that the camera is on.
  const isBeyond = Math.abs(eye.y) + (Math.hypot(width, height) / 2) * pixel > repeat / 2;
  return repeat > 0 && isBeyond && eye.y !== 0 ? [0, Math.sign(eye.y) * repeat] : [0];
}
