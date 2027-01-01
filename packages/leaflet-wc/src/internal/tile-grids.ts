import type { CRS } from "leaflet";
import { type FittingTiles, fittingTiles, gridAt, type TileLevel } from "./map-grid.js";

/** One level of a {@link WMTSGrid}: a tile matrix. */
export interface WMTSGridLevel extends TileLevel {
  /** Its name. */
  readonly id: string;
  /** How many units of the reference system a pixel has. */
  readonly resolution: number;
  /** The top left corner of the first tile, x first. */
  readonly corner: readonly [x: number, y: number];
  /** The size of a tile, in pixels. */
  readonly tileSize: readonly [width: number, height: number];
  /** How many tiles there are. */
  readonly size: readonly [columns: number, rows: number];
}

/** A grid of tiles, which a tile matrix set is. Those of `@wmts-ts/grid` have this form. */
export interface WMTSGrid {
  /** Its name, such as `WebMercatorQuad`. */
  readonly id: string;
  /** The reference system, such as `EPSG:3857`. */
  readonly crs: string;
  /** The levels, the one with the largest pixels first. */
  readonly levels: readonly WMTSGridLevel[];
}

/** One name for each reference system that is the same with x first. */
export const crsName = (code = ""): string =>
  code.replace(/^EPSG:900913$/, "EPSG:3857").replace(/^CRS:84$/, "EPSG:4326");

/** A number without the last digits, which calculations change. */
const rounded = (value: number): number => Number(value.toPrecision(12));

/** Says why none of the grids can be shown, and what to do. */
function misfit(layer: string, crs: typeof CRS, grids: readonly WMTSGrid[]): Error {
  const same = grids.find((grid) => crsName(grid.crs) === crsName(crs.code));
  if (!same) {
    const others = grids.map(({ id, crs: other }) => `${other} (${id})`).join(" and ");
    return new Error(
      `The layer "${layer}" has no tiles for a map in ${crs.code ?? "another system"}, only in ${others}`,
    );
  }
  const resolutions = same.levels.map(({ resolution }) => rounded(resolution)).join(", ");
  const corner = same.levels[0]?.corner.join(", ");
  return new Error(
    `The tiles of "${layer}" do not fit to the zooms of the map, which begin with ${rounded(gridAt(crs, 0).resolution)} units per pixel. Give the map a CRS with the resolutions of "${same.id}" (${resolutions}) and its origin (${corner})`,
  );
}

/**
 * Finds the grid that fits to a map.
 *
 * @param layer - The name of the layer, for the error.
 * @returns The name of the grid that has tiles of the most zooms, and these tiles.
 * @throws When none fits.
 */
export function fitGrid(
  layer: string,
  crs: typeof CRS,
  grids: readonly WMTSGrid[],
): { readonly id: string; readonly tiles: FittingTiles<WMTSGridLevel> } {
  const fitting = grids.flatMap(({ id, crs: own, levels }) => {
    const tiles = crsName(own) === crsName(crs.code) ? fittingTiles(crs, levels) : undefined;
    return tiles ? [{ id, tiles }] : [];
  });
  const [first] = fitting;
  if (!first) {
    throw misfit(layer, crs, grids);
  }
  const zoomsOf = ({ tiles: { minZoom, maxZoom } }: typeof first): number => maxZoom - minZoom;
  return fitting.reduce((best, one) => (zoomsOf(one) > zoomsOf(best) ? one : best), first);
}
