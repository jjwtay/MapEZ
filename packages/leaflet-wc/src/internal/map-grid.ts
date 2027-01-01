import type { Box, MapGrid } from "@mapez/client-core";
import { type Bounds, type CRS, type LeafletMap, Point } from "leaflet";

/** The reference system of a map. */
export function crsOf(map: LeafletMap): typeof CRS {
  const { crs } = map.options;
  if (!crs) {
    throw new Error("The layer needs a map with a CRS");
  }
  return crs;
}

/** Where a pixel of the world is, which does not have to be on the earth. */
const placeOf = (crs: typeof CRS, pixel: Point, zoom: number): Point =>
  crs.transformation.untransform(pixel, crs.scale(zoom));

/** Where the pixels of a zoom are, and how large they are, in the units of the reference system. */
export function gridAt(
  crs: typeof CRS,
  zoom: number,
): { readonly origin: Point; readonly resolution: number } {
  const origin = placeOf(crs, new Point(0, 0), zoom);
  const other = placeOf(crs, new Point(256, 0), zoom);
  return { origin, resolution: (other.x - origin.x) / 256 };
}

/** The box of an area that is in pixels of the world. */
export function boxAt(crs: typeof CRS, { min, max }: Bounds, zoom: number): Box {
  const northWest = placeOf(crs, min, zoom);
  const southEast = placeOf(crs, max, zoom);
  return [northWest.x, southEast.y, southEast.x, northWest.y];
}

/** The grid of the tiles of a map, as the clients of servers want it. */
export function gridOf(map: LeafletMap): MapGrid {
  const crs = crsOf(map);
  return {
    crs: crs.code,
    at(zoom) {
      const { origin, resolution } = gridAt(crs, zoom);
      return { corner: [origin.x, origin.y], resolution };
    },
  };
}
