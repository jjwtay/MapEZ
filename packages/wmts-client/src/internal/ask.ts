import {
  type LayerFeature,
  loadFeatures,
  type MapTile,
  type PartOfImage,
  pixelAt,
} from "@mapez/client-core";
import { getFeatureInfoUrl } from "@wmts-ts/request";
import type { AskWMTSOptions, WMTSTiles } from "../types.js";

/** The format to ask for: JSON when there is some, or GML for somebody who reads the answer. */
const infoFormatOf = (
  formats: readonly string[],
  { infoFormat, readInfo }: AskWMTSOptions,
): string | undefined =>
  infoFormat ??
  formats.find((format) => /^application\/(geo\+)?json/i.test(format)) ??
  (readInfo && formats.find((format) => /gml/i.test(format))) ??
  formats[0];

/**
 * Asks a WMTS server what is at a place in a tile.
 *
 * @param tiles - The tiles, of {@link chooseTiles}.
 * @param tile - The tile of the map that the place is in.
 * @param at - The place in the tile.
 * @param options - The format, and how to read the answer.
 * @returns The features, where an empty list is none. Or `undefined` at once when the layer has no tile
 * there, or the server cannot say what is where: many cannot. Another server can have the same layer
 * with WMS then.
 * @throws When the server cannot be asked, or its answer cannot be read. The promise is rejected.
 */
export function askWMTS(
  tiles: WMTSTiles,
  tile: MapTile,
  at: PartOfImage,
  options: AskWMTSOptions = {},
): Promise<readonly LayerFeature[]> | undefined {
  const { level, column, row } = tiles.tileOf(tile) ?? {};
  const infoFormat = infoFormatOf(tiles.infoFormats, options);
  if (!level || column === undefined || row === undefined || infoFormat === undefined) {
    return undefined;
  }
  const [width, height] = tiles.tileSize;
  const url = getFeatureInfoUrl(tiles.source, {
    tile: { level: level.id, column, row },
    i: pixelAt(at[0], width),
    j: pixelAt(at[1], height),
    infoFormat,
  });
  const { readInfo, init } = options;
  return url === undefined
    ? undefined
    : loadFeatures(url, { server: "WMTS", infoFormat, layers: [tiles.layer], readInfo, init });
}
