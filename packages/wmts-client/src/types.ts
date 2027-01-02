import type {
  Box,
  FittingTiles,
  MapGrid,
  MapTile,
  ReadInfo,
  RequestParameters,
} from "@mapez/client-core";
import type { parseCapabilities } from "@wmts-ts/parser";
import type { TileSource } from "@wmts-ts/request";

/** The description of a server, as `@wmts-ts/parser` reads it. */
export type WMTSCapabilities = ReturnType<typeof parseCapabilities>;

/** The options of {@link loadCapabilities}. */
export interface LoadCapabilitiesOptions {
  /** Other parameters of the request, such as a key. */
  readonly params?: RequestParameters | undefined;
  /** As for `fetch`, such as `credentials`. */
  readonly init?: RequestInit | undefined;
}

/** What to show of a server, for {@link chooseTiles}. Without the rest, it is what the server has first. */
export interface WMTSOptions {
  /** The name of the layer. */
  readonly layer: string;
  /**
   * The name of the style.
   *
   * @defaultValue The default style of the layer.
   */
  readonly style?: string | undefined;
  /**
   * The format of the images, such as `image/jpeg`.
   *
   * @defaultValue The first one of an image that the server lists.
   */
  readonly format?: string | undefined;
  /**
   * The name of the matrix set.
   *
   * @defaultValue The one that has tiles for the most zooms of the map.
   */
  readonly matrixSet?: string | undefined;
  /** The values of dimensions by name, such as a time. Without one, it is the default of the server. */
  readonly dimensions?: RequestParameters | undefined;
  /** Other parameters of all requests, such as a key. */
  readonly params?: RequestParameters | undefined;
}

/** The tiles of a layer that fit to a map. */
export interface WMTSTiles extends FittingTiles {
  /** The name of the layer. */
  readonly layer: string;
  /** The grid of the map that they fit to, for a map that can have several. */
  readonly map: MapGrid;
  /** How to ask for the tiles, for `@wmts-ts/request`. */
  readonly source: TileSource;
  /** The formats in which the server says what is at a place. */
  readonly infoFormats: readonly string[];
  /** Where the layer is, in degrees, as far as the server says it and it does not cross 180 degrees. */
  readonly bounds: Box | undefined;
  /** The address of the image for a tile of the map, or `undefined` if the layer has none there. */
  readonly urlOf: (tile: MapTile) => string | undefined;
}

/** The options of {@link askWMTS}. */
export interface AskWMTSOptions {
  /**
   * The format of the answer.
   *
   * @defaultValue JSON if the server has some. With `readInfo`, GML is next. Else it is the first one
   * that the server lists.
   */
  readonly infoFormat?: string | undefined;
  /**
   * Reads the answer, such as `readGml` of `@mapez/wms-client/gml`.
   *
   * @defaultValue One for GeoJSON.
   */
  readonly readInfo?: ReadInfo | undefined;
  /** As for `fetch`, such as a `signal`. */
  readonly init?: RequestInit | undefined;
}
