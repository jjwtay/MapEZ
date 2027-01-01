import { type Bounds, LatLng, type LatLngExpression, type LeafletMap, Point } from "leaflet";
import type { TileScheme } from "./service.js";

/** The number that ArcGIS has for the reference system of a map. */
export function wkidOfMap(map: LeafletMap): number {
  const { code } = map.options.crs ?? {};
  const wkid = Number(/^EPSG:(\d+)$/.exec(code ?? "")?.[1]);
  if (Number.isNaN(wkid)) {
    throw new Error("The ArcGIS layer needs a map whose CRS has an EPSG code");
  }
  return wkid;
}

/** A place in the reference system of the map. */
export function projectedPlace(map: LeafletMap, latLng: LatLngExpression): Point {
  const { crs } = map.options;
  if (!crs) {
    throw new Error("The ArcGIS layer needs a map with a CRS");
  }
  return crs.project(new LatLng(latLng));
}

/** A pixel of the world in the reference system of the map. */
const projected = (map: LeafletMap, pixel: Point, zoom: number): Point =>
  projectedPlace(map, map.unproject(pixel, zoom));

/** Where the pixels of a zoom are, and how large they are, in the units of the reference system. */
export function gridAt(
  map: LeafletMap,
  zoom: number,
): { readonly origin: Point; readonly resolution: number } {
  const origin = projected(map, new Point(0, 0), zoom);
  const other = projected(map, new Point(256, 0), zoom);
  return { origin, resolution: (other.x - origin.x) / 256 };
}

/** An area as the `bbox` of a request: west, south, east and north. */
export function boxOf(map: LeafletMap, { min, max }: Bounds, zoom: number): string {
  const [southWest, northEast] = [new Point(min.x, max.y), new Point(max.x, min.y)].map((corner) =>
    projected(map, corner, zoom),
  );
  return [southWest?.x, southWest?.y, northEast?.x, northEast?.y].join(",");
}

/** How many inches there are in a meter, as ArcGIS counts them. */
const INCHES = 39.37;
/** How long a degree is at the equator, in meters. */
const DEGREE = 111_319.49079327358;

/** The scale that ArcGIS shows layers by, such as 50000 for 1:50000. */
export function scaleAt(map: LeafletMap, zoom: number): number {
  // In degrees, one to the east is 1.
  const isInDegrees = Math.abs(projectedPlace(map, [0, 1]).x - 1) < 0.01;
  return gridAt(map, zoom).resolution * (isInDegrees ? DEGREE : 1) * 96 * INCHES;
}

const MAX_ZOOM = 30;

/**
 * The level of a service that has the tiles of each zoom of a map. There are none when the tiles do
 * not fit to the map.
 */
export function levelsOf(map: LeafletMap, tiles: TileScheme): ReadonlyMap<number, number> {
  const levels = new Map<number, number>();
  if (tiles.wkid !== wkidOfMap(map)) {
    return levels;
  }
  for (let zoom = 0; zoom <= MAX_ZOOM; zoom += 1) {
    const { origin, resolution } = gridAt(map, zoom);
    const found = tiles.levels.find((level) => Math.abs(level.resolution / resolution - 1) < 1e-4);
    const isInPlace = origin.distanceTo(tiles.origin) < resolution / 2;
    if (found && isInPlace) {
      levels.set(zoom, found.level);
    } else if (levels.size > 0) {
      // Tiles of the levels after a gap are not used: the last one before it is scaled.
      break;
    }
  }
  return levels;
}
