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
 * What a {@link Proj4Mapi} projects into: the geographic area the container
 * shows, the container's pixel size and the map projection.
 */
export interface Proj4Viewport {
  /** The geographic area shown by the container. */
  readonly bounds: LatLngBounds;
  /** Container width in pixels. Must be a finite number greater than zero. */
  readonly width: number;
  /** Container height in pixels. Must be a finite number greater than zero. */
  readonly height: number;
  /**
   * The map projection: any definition proj4 accepts, such as a registered
   * code (`"EPSG:3857"`), a PROJ string or WKT.
   *
   * @defaultValue `"EPSG:3857"` (Web Mercator)
   */
  readonly projection?: string;
}
