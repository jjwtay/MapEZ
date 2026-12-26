/** All polygons in one projection. */
import type { Proj4Projection, ProjectedBounds } from "@mapez/mapi-proj4";
import { inSlices } from "./in-slices.js";
import { type PolygonSet, readDegrees } from "./polygon-set.js";

/** The bounds of a polygon that the projection cannot show: they are in no image. */
const NOWHERE: ProjectedBounds = [Infinity, Infinity, -Infinity, -Infinity];

export class ProjectedSet {
  readonly projection: Proj4Projection;
  /** Where `positions` of the set are, each polygon measured from its own corner. */
  readonly points: Float32Array;
  /** Four numbers for each polygon. */
  readonly #bounds: Float64Array;

  private constructor(projection: Proj4Projection, set: PolygonSet) {
    this.projection = projection;
    this.points = new Float32Array(set.positions.length);
    this.#bounds = new Float64Array(set.areas.length * 4);
  }

  /** Projects each position once. */
  static async project(set: PolygonSet, projection: Proj4Projection): Promise<ProjectedSet> {
    const projected = new ProjectedSet(projection, set);
    let degrees = new Float64Array(1024);
    let [ring, start] = [0, 0];
    await inSlices(set.areas.length, (polygon) => {
      const lastRing = set.polygonEnds[polygon] ?? ring;
      const end = set.ringEnds[lastRing - 1] ?? start;
      if (degrees.length < 2 * (end - start)) {
        degrees = new Float64Array(4 * (end - start));
      }
      readDegrees(set, start, end, degrees);
      const ends = Array.from(set.ringEnds.subarray(ring, lastRing), (ringEnd) => ringEnd - start);
      const shape = projection.projectShape(
        degrees.subarray(0, 2 * (end - start)),
        ends,
        projected.points.subarray(2 * start, 2 * end),
      );
      projected.#bounds.set(shape?.bounds ?? NOWHERE, 4 * polygon);
      ring = lastRing;
      start = end;
      return true;
    });
    return projected;
  }

  boundsOf(polygon: number): ProjectedBounds {
    const at = 4 * polygon;
    const [minX = 0, minY = 0, maxX = 0, maxY = 0] = [
      this.#bounds[at],
      this.#bounds[at + 1],
      this.#bounds[at + 2],
      this.#bounds[at + 3],
    ];
    return [minX, minY, maxX, maxY];
  }
}
