import { type Bounds, type Coords, type CRS, type LeafletMap, Point } from "leaflet";

/** West, south, east and north, in the units of a reference system. */
export type Box = readonly [west: number, south: number, east: number, north: number];

/** The tiles of a server at one scale. */
export interface TileLevel {
  /** How large a pixel is, in the units of the reference system. */
  readonly resolution: number;
  /** The top left corner of the first tile. */
  readonly corner: readonly [x: number, y: number];
  /** The size of a tile, in pixels. */
  readonly tileSize: readonly [width: number, height: number];
}

/** A tile of a server. */
export interface LevelTile<L extends TileLevel> {
  readonly level: L;
  readonly column: number;
  readonly row: number;
}

/** The levels of a server whose tiles are at the places of those of a map. */
export interface FittingTiles<L extends TileLevel> {
  readonly tileSize: Point;
  /** The first zoom that has tiles. */
  readonly minZoom: number;
  /** The last zoom that has tiles. */
  readonly maxZoom: number;
  /** The tile of the server that is at the place of one of the map. There is none before the first. */
  readonly tileOf: (coords: Pick<Coords, "x" | "y" | "z">) => LevelTile<L> | undefined;
}

interface FittingLevel<L extends TileLevel> {
  readonly level: L;
  /** Which tile of the map is the first one of the level. */
  readonly first: Point;
}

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

const MAX_ZOOM = 30;

/** How far the sizes of pixels can be apart and still be the same, since servers round them. */
const SAME_SIZE = 1e-4;

/** The same for corners, as a part of how far they are from the origin of the reference system. */
const SAME_PLACE = 1e-7;

/** The level that has the tiles of a zoom, if there is one. */
function fittingLevel<L extends TileLevel>(
  { origin, resolution }: ReturnType<typeof gridAt>,
  levels: readonly L[],
): FittingLevel<L> | undefined {
  const level = levels.find((one) => Math.abs(one.resolution / resolution - 1) < SAME_SIZE);
  if (!level) {
    return undefined;
  }
  const size = new Point(...level.tileSize).multiplyBy(resolution);
  const corner = new Point(...level.corner);
  const first = new Point(corner.x - origin.x, origin.y - corner.y).unscaleBy(size).round();
  const place = new Point(origin.x + first.x * size.x, origin.y - first.y * size.y);
  const tolerance = Math.max(resolution / 2, SAME_PLACE * Math.hypot(corner.x, corner.y));
  return place.distanceTo(corner) < tolerance ? { level, first } : undefined;
}

/**
 * Finds the levels of a server that have the tiles of each zoom of a map. Both have to be in the same
 * reference system.
 *
 * @returns The tiles, or `undefined` when none fit to the map.
 */
export function fittingTiles<L extends TileLevel>(
  crs: typeof CRS,
  levels: readonly L[],
): FittingTiles<L> | undefined {
  const fitting = new Map<number, FittingLevel<L>>();
  for (let zoom = 0; zoom <= MAX_ZOOM; zoom += 1) {
    const [lowest] = fitting.values();
    const tileSize = lowest?.level.tileSize;
    const found = fittingLevel(
      gridAt(crs, zoom),
      // A layer of Leaflet has tiles of one size.
      levels.filter((level) => !tileSize || String(level.tileSize) === String(tileSize)),
    );
    if (found) {
      fitting.set(zoom, found);
    } else if (fitting.size > 0) {
      // Tiles of the levels after a gap are not used: the last one before it is scaled.
      break;
    }
  }
  const [lowest] = fitting.values();
  const zooms = [...fitting.keys()];
  return (
    lowest && {
      tileSize: new Point(...lowest.level.tileSize),
      minZoom: Math.min(...zooms),
      maxZoom: Math.max(...zooms),
      tileOf({ x, y, z }) {
        const { level, first } = fitting.get(z) ?? {};
        if (!level || !first || x < first.x || y < first.y) {
          return undefined;
        }
        return { level, column: x - first.x, row: y - first.y };
      },
    }
  );
}
