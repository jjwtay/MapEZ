/** A position in the units of a projection, mostly metres: x to the east and y to the north. */
export type ProjectedPoint = readonly [x: number, y: number];

/** A box in the units of a projection. */
export type ProjectedBounds = readonly [min: ProjectedPoint, max: ProjectedPoint];

/**
 * An area in WGS 84 degrees, such as the "area of use" that epsg.io has for each CRS. One that
 * crosses the 180° line has `west` greater than `east`.
 */
export interface GeographicArea {
  /** The longitude of the western edge. */
  readonly west: number;
  /** The latitude of the southern edge. */
  readonly south: number;
  /** The longitude of the eastern edge. */
  readonly east: number;
  /** The latitude of the northern edge. */
  readonly north: number;
}

/** Where the map is: `bounds` or an `area`, and not both. No tiles are loaded outside of it. */
export type Proj4CRSBounds =
  | {
      /** The box of the map in the units of the projection, as a tile service gives it. */
      readonly bounds: ProjectedBounds;
      /** Not together with `bounds`. */
      readonly area?: never;
    }
  | {
      /**
       * The area of the map in degrees. Its bounds are measured at each degree or closer, so they
       * can be a little too small: use `bounds` to match the tiles of a service.
       */
      readonly area: GeographicArea;
      /** Not together with `area`. */
      readonly bounds?: never;
    };

/** The options of {@link createProj4CRS}. */
export type Proj4CRSOptions = Proj4CRSBounds & {
  /**
   * The projection, as a PROJ string or WKT. epsg.io has both for each code. It is only used for
   * this CRS, and not registered with proj4.
   *
   * @defaultValue What proj4 knows by the code: a few built-in ones, and those added with
   * `proj4.defs`.
   */
  readonly definition?: string;
  /**
   * How many units of the projection a pixel has at each zoom level, from the largest to the
   * smallest. After the last, the zoom levels go on with the same ratio, or double if there is
   * just one.
   *
   * @defaultValue The bounds fit on one tile of 256 pixels at zoom 0, and each level doubles.
   */
  readonly resolutions?: readonly number[];
  /**
   * The top left corner of the tile at column 0 and row 0.
   *
   * @defaultValue The top left corner of the bounds.
   */
  readonly origin?: ProjectedPoint;
};
