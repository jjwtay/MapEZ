import type { Proj4Projection } from "./internal/proj4-projection.js";
import type { LatLngBounds, ProjectedBounds } from "./types.js";

/** The area that a container shows, in degrees or in the units of the projection. */
export type Proj4ViewportArea =
  | {
      /** The geographic area shown by the container. */
      readonly bounds: LatLngBounds;
      /** Not together with `bounds`. */
      readonly projectedBounds?: never;
    }
  | {
      /**
       * The area in the units of the projection instead. It is exact, and also
       * works where bounds in degrees do not, such as around a pole.
       */
      readonly projectedBounds: ProjectedBounds;
      /** Not together with `projectedBounds`. */
      readonly bounds?: never;
    };

/**
 * What a {@link Proj4Mapi} projects into: the area the container shows, the
 * container's pixel size and the map projection.
 */
export type Proj4Viewport = Proj4ViewportArea & {
  /** Container width in pixels. Must be a finite number greater than zero. */
  readonly width: number;
  /** Container height in pixels. Must be a finite number greater than zero. */
  readonly height: number;
  /**
   * The map projection: any definition that {@link Proj4Projection} accepts,
   * such as a code (`"EPSG:3857"`), a PROJ string or WKT. Or a
   * {@link Proj4Projection} itself, which saves reading the definition again
   * for each viewport.
   *
   * @defaultValue `"EPSG:3857"` (Web Mercator)
   */
  readonly projection?: string | Proj4Projection;
};
