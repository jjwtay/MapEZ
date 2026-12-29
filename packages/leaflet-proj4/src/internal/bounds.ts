import type { GeographicArea, Proj4CRSBounds, ProjectedBounds } from "../types.js";
import type { Conversion } from "./one-sided.js";

/** Numbers from `start` to `end`, one apart or closer. */
function steps(start: number, end: number): readonly number[] {
  const count = Math.max(1, Math.ceil(end - start));
  return Array.from({ length: count + 1 }, (_, i) => start + ((end - start) * i) / count);
}

/** The box around an area. Its corners are not enough: a pole, for one, is in the middle. */
function measure({ west, south, east, north }: GeographicArea, converter: Conversion) {
  if (![west, south, east, north].every(Number.isFinite) || south >= north || west === east) {
    throw new RangeError(
      `area needs south < north and west other than east, got ${JSON.stringify({ west, south, east, north })}`,
    );
  }
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const lng of steps(west, west > east ? east + 360 : east)) {
    for (const lat of steps(south, north)) {
      const [x = Number.NaN, y = Number.NaN] = converter.forward([lng, lat]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new RangeError(`The projection has no place for ${lat}, ${lng}: give a smaller area`);
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return [
    [minX, minY],
    [maxX, maxY],
  ] as const;
}

/** The bounds of a map, in the units of the projection. */
export function boundsFor(
  { bounds, area }: Proj4CRSBounds,
  converter: Conversion,
): ProjectedBounds {
  if ((bounds === undefined) === (area === undefined)) {
    throw new TypeError("Give either bounds or an area");
  }
  const box = area === undefined ? bounds : measure(area, converter);
  const [[minX, minY], [maxX, maxY]] = box;
  if (![minX, minY, maxX, maxY].every(Number.isFinite) || minX >= maxX || minY >= maxY) {
    throw new RangeError(
      `bounds need a min that is less than their max, got ${JSON.stringify(box)}`,
    );
  }
  return box;
}
