import type { ProjectedBounds } from "../types.js";

/** Leaflet's default size of a tile, in pixels. */
const TILE_SIZE = 256;

/** The resolutions of a CRS. Leaflet needs two or more, and goes on from the last two. */
export function resolutionsFor(
  resolutions: readonly number[] | undefined,
  [[minX, minY], [maxX, maxY]]: ProjectedBounds,
): number[] {
  const given = resolutions ?? [Math.max(maxX - minX, maxY - minY) / TILE_SIZE];
  const [first] = given;
  const isValid = given.every(
    (resolution, i) =>
      Number.isFinite(resolution) && resolution > 0 && resolution < (given[i - 1] ?? Infinity),
  );
  if (first === undefined || !isValid) {
    throw new RangeError(
      `resolutions have to be numbers above 0, from the largest to the smallest, got [${given.join(", ")}]`,
    );
  }
  return given.length === 1 ? [first, first / 2] : [...given];
}
