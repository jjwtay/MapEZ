import { Bounds, type CRS, LatLng, Point } from "leaflet";
import type { ProjectedBounds } from "../types.js";
import type { Conversion } from "./one-sided.js";

/** How often the way to the edge of the map is halved, to find where it is. */
const HALVINGS = 40;

/**
 * How far from the middle a point can be at most, in sizes of the map. The other pole of a polar
 * projection is at 10^23 meters, where adding one to the number of a tile gives the same number:
 * Leaflet would count tiles forever.
 */
const FARTHEST = 100_000;

/** Two numbers: a place in degrees, longitude first, or a point of the projection. */
type Pair = readonly [number, number];
type Convert = (pair: [number, number]) => number[];

function convert(by: Convert, [a, b]: Pair): Pair | undefined {
  const [x = Number.NaN, y = Number.NaN] = by([a, b]);
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : undefined;
}

/**
 * Converts `to`. If it has no counterpart, gives that of the last one that has, on the straight
 * way there from `from`. Leaflet asks for places beside the earth, such as the corners of the
 * map, and throws when it gets NaN.
 */
function convertNear(by: Convert, from: Pair, start: Pair, to: Pair): Pair {
  const direct = convert(by, to);
  if (direct) {
    return direct;
  }
  let last = start;
  let [near, far] = [0, 1];
  for (let i = 0; i < HALVINGS; i += 1) {
    const part = (near + far) / 2;
    const found = convert(by, [
      from[0] + (to[0] - from[0]) * part,
      from[1] + (to[1] - from[1]) * part,
    ]);
    if (found) {
      last = found;
      near = part;
    } else {
      far = part;
    }
  }
  return last;
}

/** Brings a point that is too far away closer, in the same direction. */
function within(limit: number, [midX, midY]: Pair, [x, y]: Pair): Pair {
  const distance = Math.hypot(x - midX, y - midY);
  if (distance <= limit) {
    return [x, y];
  }
  const part = limit / distance;
  return [midX + (x - midX) * part, midY + (y - midY) * part];
}

/** A projection of Leaflet that proj4 calculates. */
export function projectionFor(
  { forward, inverse }: Conversion,
  [[minX, minY], [maxX, maxY]]: ProjectedBounds,
): typeof CRS.projection {
  const middle: Pair = [(minX + maxX) / 2, (minY + maxY) / 2];
  const limit = FARTHEST * Math.max(maxX - minX, maxY - minY);
  const middlePlace = convert(inverse, middle);
  if (!middlePlace) {
    throw new RangeError(`The middle of the bounds, ${middle.join(", ")}, is not on the earth`);
  }
  return {
    bounds: new Bounds([minX, minY], [maxX, maxY]),
    project({ lat, lng }) {
      const [x, y] = within(limit, middle, convertNear(forward, middlePlace, middle, [lng, lat]));
      return new Point(x, y);
    },
    unproject({ x, y }) {
      const [lng, lat] = convertNear(inverse, middle, middlePlace, [x, y]);
      return new LatLng(lat, lng);
    },
  };
}
