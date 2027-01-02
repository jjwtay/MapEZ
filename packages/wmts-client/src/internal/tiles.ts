import {
  type Box,
  type FittingGrid,
  fittingGrid,
  type MapGrid,
  type MapTile,
  misfit,
  type TileGrid,
} from "@mapez/client-core";
import { layersOf, tileGridOf, tileSourceOf } from "@wmts-ts/parser";
import { getTileUrl, type TileSource } from "@wmts-ts/request";
import type { WMTSCapabilities, WMTSOptions, WMTSTiles } from "../types.js";

type Layer = ReturnType<typeof layersOf>[number];
type Grid = TileSource["grid"];

/** How many names a message has at most. */
const MANY = 20;

function layerOf(capabilities: WMTSCapabilities, name: string): Layer {
  const layers = layersOf(capabilities);
  const found = layers.find(({ Identifier }) => Identifier.value === name);
  if (!found) {
    const others =
      layers.length > MANY
        ? `but ${layers.length} others`
        : `only ${layers.map(({ Identifier }) => `"${Identifier.value}"`).join(", ")}`;
    throw new Error(`The WMTS server has no layer "${name}", ${others}`);
  }
  return found;
}

/** The format to ask for when none is given: the first one of an image. */
function imageFormat({ Identifier, Format }: Layer): string {
  const found = Format.find((format) => format.startsWith("image/"));
  if (found === undefined) {
    throw new Error(
      `The layer "${Identifier.value}" has no images, only ${Format.join(" and ") || "nothing"}`,
    );
  }
  return found;
}

/** The grids of a layer. Those in a system that is not known are left out as long as there are others. */
function gridsOf(capabilities: WMTSCapabilities, sets: readonly string[]): readonly Grid[] {
  const problems: unknown[] = [];
  const grids = sets.flatMap((set) => {
    try {
      return [tileGridOf(capabilities, set)];
    } catch (error) {
      problems.push(error);
      return [];
    }
  });
  if (grids.length === 0 && problems.length > 0) {
    throw problems[0];
  }
  return grids;
}

/** The box around those of a layer, if all of them are in one world. */
function boundsOf({ BoundingBox = [] }: Layer): Box | undefined {
  const boxes = BoundingBox.filter((box) => box.kind === "WGS84BoundingBox").map(
    ({ LowerCorner: [west = 0, south = 0], UpperCorner: [east = 0, north = 0] }) =>
      ({ west, south, east, north }) as const,
  );
  const isUsable = boxes.every(
    ({ west, south, east, north }) => west >= -180 && west < east && east <= 180 && south < north,
  );
  return boxes.length > 0 && isUsable
    ? [
        Math.min(...boxes.map(({ west }) => west)),
        Math.min(...boxes.map(({ south }) => south)),
        Math.max(...boxes.map(({ east }) => east)),
        Math.max(...boxes.map(({ north }) => north)),
      ]
    : undefined;
}

/** How many zooms there are after the first one. */
const zoomsOf = ({ tiles }: FittingGrid): number => tiles.maxZoom - tiles.minZoom;

/** The grid of the map that has tiles for the most zooms, and which ones. */
function bestOf(
  maps: readonly MapGrid[],
  grids: readonly TileGrid[],
): (FittingGrid & { readonly map: MapGrid }) | undefined {
  const fitting = maps.flatMap((map) => {
    const found = fittingGrid(map, grids);
    return found ? [{ ...found, map }] : [];
  });
  const most = Math.max(...fitting.map(zoomsOf));
  return fitting.find((one) => zoomsOf(one) === most);
}

/**
 * Chooses the tiles of a layer that fit to a map.
 *
 * @param capabilities - The description of the server, of {@link loadCapabilities}.
 * @param map - The grid of the map, such as `WEB_MERCATOR` of `@mapez/client-core`. Or several for a map
 * that can have any of them, such as a globe: it is the one with the most zooms then, and else the first.
 * @param options - The layer, and what to show of it.
 * @returns The tiles.
 * @throws When the server does not have what is asked for, or nothing that fits to the map. The
 * message says what it has.
 *
 * @example
 * ```ts
 * import { WEB_MERCATOR } from "@mapez/client-core";
 * import { chooseTiles, loadCapabilities } from "@mapez/wmts-client";
 *
 * const capabilities = await loadCapabilities("https://example.com/wmts");
 * const tiles = chooseTiles(capabilities, WEB_MERCATOR, { layer: "roads" });
 * image.src = tiles.urlOf({ x: 4, y: 2, z: 3 }) ?? "";
 * ```
 */
export function chooseTiles(
  capabilities: WMTSCapabilities,
  map: MapGrid | readonly MapGrid[],
  { layer: name, style, format, matrixSet, dimensions = {}, params }: WMTSOptions,
): WMTSTiles {
  const layer = layerOf(capabilities, name);
  const sourceFor = (grid: Grid): TileSource =>
    tileSourceOf(capabilities, name, {
      grid,
      format: format ?? imageFormat(layer),
      dimensions: Object.fromEntries(
        Object.entries(dimensions).map(([dimension, value]) => [dimension, String(value)]),
      ),
      ...(style !== undefined && { style }),
    });
  const sets = layer.TileMatrixSetLink.map(({ TileMatrixSet }) => TileMatrixSet);
  const sources = new Map(
    gridsOf(capabilities, matrixSet === undefined ? sets : [matrixSet]).map((grid) => [
      grid.id,
      sourceFor(grid),
    ]),
  );
  const grids = [...sources.values()].map(({ grid: { id, crs, levels }, limits }) => ({
    id,
    crs,
    levels: levels.filter((level) => !limits || Object.hasOwn(limits, level.id)),
  }));
  const fitting = bestOf("crs" in map ? [map] : map, grids);
  const found = fitting && sources.get(fitting.id);
  if (!found) {
    throw misfit(map, name, grids);
  }
  const { tiles } = fitting;
  const source = { ...found, ...(params && { params }) };
  return {
    ...tiles,
    layer: name,
    map: fitting.map,
    source,
    infoFormats: [...(layer.InfoFormat ?? []), ...Object.keys(source.infoTemplates ?? {})],
    bounds: boundsOf(layer),
    urlOf(tile: MapTile) {
      const { level, column, row } = tiles.tileOf(tile) ?? {};
      return level && getTileUrl(source, { level: level.id, column: column ?? 0, row: row ?? 0 });
    },
  };
}
