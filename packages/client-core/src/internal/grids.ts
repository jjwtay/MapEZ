import type {
  FittingGrid,
  FittingTiles,
  GridLevel,
  MapGrid,
  MapGridOptions,
  MapZoom,
  TileGrid,
} from "../types.js";
import { isSameCrs, metersPerUnit } from "./places.js";

/**
 * Describes a map whose pixels have half the size at each next zoom, which most maps have.
 *
 * For another one, such as with a list of resolutions, write a {@link MapGrid} yourself.
 *
 * @param options - The reference system, where the first tile starts, and the size of a pixel.
 * @returns The grid of the map.
 *
 * @example
 * ```ts
 * const dutch = mapGrid({
 *   crs: "EPSG:28992",
 *   corner: [-285401.92, 903401.92],
 *   resolution: 3440.64,
 * });
 * ```
 */
export const mapGrid = ({ crs, corner, resolution }: MapGridOptions): MapGrid => ({
  crs,
  at: (zoom) => ({ corner, resolution: resolution / 2 ** zoom }),
});

/** Half the width of the world in web mercator, in meters. */
const HALF = metersPerUnit("EPSG:4326") * 180;

/** The grid of most maps: web mercator, with the world on one tile of 256 pixels at zoom 0. */
export const WEB_MERCATOR: MapGrid = mapGrid({
  crs: "EPSG:3857",
  corner: [-HALF, HALF],
  resolution: (2 * HALF) / 256,
});

/** The grid of maps in degrees, with the world on two tiles of 256 pixels at zoom 0. */
export const DEGREES: MapGrid = mapGrid({
  crs: "EPSG:4326",
  corner: [-180, 90],
  resolution: 180 / 256,
});

interface FittingLevel {
  readonly level: GridLevel;
  /** Which tile of the map is the first one of the level. */
  readonly first: readonly [column: number, row: number];
}

const MAX_ZOOM = 30;

/** How far the sizes of pixels can be apart and still be the same, since servers round them. */
const SAME_SIZE = 1e-4;

/** The same for corners, as a part of how far they are from the origin of the reference system. */
const SAME_PLACE = 1e-7;

/** The level that has the tiles of a zoom, if there is one. */
function fittingLevel(
  { corner: [west, north], resolution }: MapZoom,
  levels: readonly GridLevel[],
): FittingLevel | undefined {
  const level = levels.find((one) => Math.abs(one.resolution / resolution - 1) < SAME_SIZE);
  if (!level) {
    return undefined;
  }
  const [x, y] = level.corner;
  const width = level.tileSize[0] * resolution;
  const height = level.tileSize[1] * resolution;
  const column = Math.round((x - west) / width);
  const row = Math.round((north - y) / height);
  const distance = Math.hypot(west + column * width - x, north - row * height - y);
  const tolerance = Math.max(resolution / 2, SAME_PLACE * Math.hypot(x, y));
  return distance < tolerance ? { level, first: [column, row] } : undefined;
}

/**
 * Finds the levels of a server that have the tiles of each zoom of a map. Both have to be in the same
 * reference system.
 *
 * @param map - The grid of the map.
 * @param levels - The levels of the server.
 * @returns The tiles, or `undefined` when none fit to the map.
 */
export function fittingTiles(map: MapGrid, levels: readonly GridLevel[]): FittingTiles | undefined {
  const fitting = new Map<number, FittingLevel>();
  for (let zoom = 0; zoom <= MAX_ZOOM; zoom += 1) {
    const [lowest] = fitting.values();
    const tileSize = lowest?.level.tileSize;
    const found = fittingLevel(
      map.at(zoom),
      // The tiles of a layer have one size in most map libraries.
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
      tileSize: lowest.level.tileSize,
      minZoom: Math.min(...zooms),
      maxZoom: Math.max(...zooms),
      tileOf({ x, y, z }) {
        const { level, first } = fitting.get(z) ?? {};
        if (!level || !first) {
          return undefined;
        }
        const [column, row] = [x - first[0], y - first[1]];
        const [columns, rows] = level.size ?? [Infinity, Infinity];
        return column >= 0 && row >= 0 && column < columns && row < rows
          ? { level, column, row }
          : undefined;
      },
    }
  );
}

/** How many zooms there are after the first one. */
const zoomsOf = ({ minZoom, maxZoom }: FittingTiles): number => maxZoom - minZoom;

/**
 * Finds the grid of a server that fits to a map.
 *
 * @param map - The grid of the map.
 * @param grids - The grids of the server, which can be in several reference systems.
 * @returns The name of the grid that has tiles of the most zooms, and these tiles. Or `undefined`
 * when none fits: {@link misfit} says why.
 */
export function fittingGrid(map: MapGrid, grids: readonly TileGrid[]): FittingGrid | undefined {
  let best: FittingGrid | undefined;
  for (const { id, crs, levels } of grids) {
    const tiles = isSameCrs(crs, map.crs) ? fittingTiles(map, levels) : undefined;
    if (tiles && (!best || zoomsOf(tiles) > zoomsOf(best.tiles))) {
      best = { id, tiles };
    }
  }
  return best;
}

/** A number without the last digits, which calculations change. */
const rounded = (value: number): number => Number(value.toPrecision(12));

/**
 * Says why no grid of a server fits to a map, and what to do.
 *
 * @param map - The grid of the map, or those that it can have.
 * @param layer - The name of the layer.
 * @param grids - The grids that {@link fittingGrid} found none of.
 * @returns The error, to throw or to show.
 */
export function misfit(
  map: MapGrid | readonly MapGrid[],
  layer: string,
  grids: readonly TileGrid[],
): Error {
  const isOne = "crs" in map;
  const maps = isOne ? [map] : map;
  for (const { crs, at } of maps) {
    const same = grids.find((grid) => isSameCrs(grid.crs, crs));
    if (same) {
      const resolutions = same.levels.map(({ resolution }) => rounded(resolution)).join(", ");
      const corner = same.levels[0]?.corner.join(", ");
      const own = `The tiles of "${layer}" do not fit to the zooms of the map, which begin with ${rounded(at(0).resolution)} units per pixel`;
      return new Error(
        isOne
          ? `${own}. Give the map a CRS with the resolutions of "${same.id}" (${resolutions}) and its origin (${corner})`
          : `${own} in ${crs}. Those of "${same.id}" have ${resolutions}`,
      );
    }
  }
  const systems = maps.map(({ crs }) => crs ?? "another system").join(" or ");
  const others = grids.map(({ id, crs }) => `${crs} (${id})`).join(" and ");
  return new Error(`The layer "${layer}" has no tiles for a map in ${systems}, only in ${others}`);
}
