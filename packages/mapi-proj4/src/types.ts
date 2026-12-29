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
   * The number of points up to the end of each ring. These are the `ringEnds`
   * that were given, unless a way along a pole was added: see
   * {@link ProjectShapeOptions.isArea}.
   */
  readonly ringEnds: ArrayLike<number>;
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

/** The options of {@link Proj4Projection.projectShape}. */
export interface ProjectShapeOptions {
  /**
   * Whether the rings are around areas, and not lines. A ring that goes around
   * a pole then also gets the way along the edge of the map and the pole, in a
   * projection that repeats the world. Without that, filling it gives no area
   * up to the pole. The pole is the one on whose side the ring is.
   *
   * Such a shape has more points than positions, and starts at the edge of the
   * map. To draw its outline without the way along the pole, project it as a
   * line.
   *
   * @defaultValue `false`
   */
  readonly isArea?: boolean;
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
