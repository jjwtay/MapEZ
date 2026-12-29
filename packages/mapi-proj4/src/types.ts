/**
 * A geographic rectangle in WGS 84 degrees. Bounds that cross the
 * antimeridian have `west` greater than `east`, such as
 * `{ west: 170, east: -170 }`. Longitudes past ±180, such as
 * `{ west: 170, east: 190 }`, are also accepted.
 */
export interface LatLngBounds {
  /** Latitude of the northern edge. Must be greater than `south`. */
  readonly north: number;
  /** Latitude of the southern edge. */
  readonly south: number;
  /**
   * Longitude of the eastern edge. When it is less than `west`, the bounds
   * cross the antimeridian. Must not equal `west`.
   */
  readonly east: number;
  /** Longitude of the western edge. */
  readonly west: number;
}

/**
 * A box in the units of a projection, such as the `BBOX` of a WMS request:
 * west, south, east and north.
 */
export type ProjectedBounds = readonly [minX: number, minY: number, maxX: number, maxY: number];

/** A shape that {@link Proj4Projection.projectShape} has projected. */
export interface ProjectedShape {
  /**
   * The points of all rings after each other: x, y, x, y and so on, measured
   * from the south-west corner of `bounds`. {@link ContainerPlacement} turns
   * them into pixels.
   */
  readonly points: Float32Array;
  /**
   * The box around the shape. Across the 180° line, it goes on past the edge
   * of the world.
   */
  readonly bounds: ProjectedBounds;
}

/**
 * How to turn the points of a {@link ProjectedShape} into pixels of the
 * container: `x * scaleX + offsetX` and `y * scaleY + offsetY`.
 */
export interface ContainerPlacement {
  /** Pixels per unit of the projection. */
  readonly scaleX: number;
  /** The pixel of the western edge of the shape. */
  readonly offsetX: number;
  /** Pixels per unit of the projection. Negative, since pixels grow downwards. */
  readonly scaleY: number;
  /** The pixel of the southern edge of the shape. */
  readonly offsetY: number;
}

/** The options of {@link Proj4Projection.unprojectPositions}. */
export interface UnprojectOptions {
  /**
   * Whether each place is projected again, to see if the point is on the map.
   * Without it, a point beside the map can get a place at the edge of it. It
   * takes up to half of the time, and is not needed for points that are known
   * to be on the earth, such as those of a file.
   *
   * @defaultValue `true`
   */
  readonly check?: boolean;
}
