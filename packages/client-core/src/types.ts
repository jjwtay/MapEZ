// Features -----------------------------------------------------------------

/** Something that a server has at a place. It has the same form for each kind of server. */
export interface LayerFeature {
  /** The layer that it is of, as far as the answer says. */
  readonly layer?: string | undefined;
  /** What tells it from others, if the server has that. */
  readonly id?: string | number | undefined;
  /** What the server says about it, by name. */
  readonly properties: Readonly<Record<string, unknown>>;
  /**
   * The feature as the server gave it, such as of GeoJSON. Its geometry is there, often in the
   * reference system of the map and not in degrees.
   */
  readonly source: unknown;
}

/**
 * Reads the answer of a server into features.
 *
 * @param text - The answer, which is not empty and not an error.
 * @param type - What the server says that it is, such as `text/html`.
 * @returns The features. An empty list is no hit.
 */
export type ReadInfo = (
  text: string,
  type: string,
) => readonly LayerFeature[] | PromiseLike<readonly LayerFeature[]>;

/** The options of {@link loadFeatures}. */
export interface LoadFeaturesOptions {
  /** What kind of server it is, for messages, such as `WMS`. */
  readonly server: string;
  /** The format that was asked for. */
  readonly infoFormat: string;
  /** The names of the layers that are asked, to say which one a feature is of. */
  readonly layers: readonly string[];
  /**
   * Reads the answer into features.
   *
   * @defaultValue One for GeoJSON.
   */
  readonly readInfo?: ReadInfo | undefined;
  /** As for `fetch`, such as a `signal`. */
  readonly init?: RequestInit | undefined;
}

/** Parameters of a request by name, such as a time or a key. */
export type RequestParameters = Readonly<Record<string, string | number | boolean>>;

// Places -------------------------------------------------------------------

/**
 * A point in a reference system, in its units. It has x first, also in systems such as `EPSG:4326`:
 * the longitude before the latitude.
 */
export type PointInCrs = readonly [x: number, y: number];

/** A box in a reference system, in its units. It has x first, as {@link PointInCrs}. */
export type Box = readonly [west: number, south: number, east: number, north: number];

/** A place in an image: how far it is from the left and from the top, from 0 to 1. */
export type PartOfImage = readonly [x: number, y: number];

/** An image of a part of a map, such as a tile. */
export interface ShownImage {
  /** The reference system, such as `EPSG:3857`. */
  readonly crs: string;
  /** What it shows. */
  readonly box: Box;
  /** Its width, in pixels. */
  readonly width: number;
  /** Its height, in pixels. */
  readonly height: number;
}

/** A place in an image of a map, to ask a server about. */
export interface PlaceInImage extends ShownImage {
  /** Where it is in the image. */
  readonly at: PartOfImage;
}

/** A place on a map as it is shown. */
export interface MapPoint {
  /** The reference system, such as `EPSG:3857`. */
  readonly crs: string;
  /** The place in that system. {@link pointIn} makes it of degrees. */
  readonly point: PointInCrs;
  /** How many units of the system a pixel has. */
  readonly resolution: number;
  /**
   * How long a unit is, in meters. Servers that show layers by the scale need it.
   *
   * @defaultValue That of the function {@link metersPerUnit}, which only knows degrees by the names
   * `EPSG:4326` and `CRS:84`.
   */
  readonly metersPerUnit?: number;
}

// Grids --------------------------------------------------------------------

/** One level of a {@link TileGrid}. */
export interface GridLevel {
  /** Its name. */
  readonly id: string;
  /** How many units of the reference system a pixel has. */
  readonly resolution: number;
  /** The top left corner of the first tile, x first. */
  readonly corner: readonly [x: number, y: number];
  /** The size of a tile, in pixels. */
  readonly tileSize: readonly [width: number, height: number];
  /**
   * How many tiles there are.
   *
   * @defaultValue None: it is not known.
   */
  readonly size?: readonly [columns: number, rows: number];
}

/** The grid of the tiles of a server. Those of `@wmts-ts/grid` have this form. */
export interface TileGrid {
  /** Its name, such as `WebMercatorQuad`. */
  readonly id: string;
  /** The reference system, such as `EPSG:3857`. */
  readonly crs: string;
  /** The levels, the one with the largest pixels first. */
  readonly levels: readonly GridLevel[];
}

/** A tile of a server. */
export interface GridTile {
  /** The level that it is in. */
  readonly level: GridLevel;
  /** The column, from 0 at the left. */
  readonly column: number;
  /** The row, from 0 at the top. */
  readonly row: number;
}

/** Where the pixels of a map are at a zoom, and how large they are. */
export interface MapZoom {
  /** The top left corner of the tile 0, 0. */
  readonly corner: PointInCrs;
  /** How many units of the reference system a pixel has. */
  readonly resolution: number;
}

/** How a map divides its reference system into tiles. It is all that a map has to say. */
export interface MapGrid {
  /** The reference system, such as `EPSG:3857`, or `undefined` for one without a name. */
  readonly crs: string | undefined;
  /** What the map has at a zoom. */
  readonly at: (zoom: number) => MapZoom;
}

/** The options of {@link mapGrid}. */
export interface MapGridOptions {
  /** The reference system, such as `EPSG:3857`. */
  readonly crs: string;
  /** The top left corner of the tile 0, 0. */
  readonly corner: PointInCrs;
  /** How many units a pixel has at zoom 0. */
  readonly resolution: number;
}

/** The grid of a server that fits to a map, of {@link fittingGrid}. */
export interface FittingGrid {
  /** Its name. */
  readonly id: string;
  /** Its tiles, by those of the map. */
  readonly tiles: FittingTiles;
}

/** A tile of a map, by its column, its row and its zoom. */
export interface MapTile {
  /** The column. */
  readonly x: number;
  /** The row, from the top. */
  readonly y: number;
  /** The zoom. */
  readonly z: number;
}

/** The levels of a server whose tiles are at the places of those of a map. */
export interface FittingTiles {
  /** The size of a tile, in pixels. */
  readonly tileSize: readonly [width: number, height: number];
  /** The first zoom of the map that has tiles. */
  readonly minZoom: number;
  /** The last zoom that has tiles. */
  readonly maxZoom: number;
  /** The tile of the server at the place of one of the map, which has the size `tileSize` too. There can be none. */
  readonly tileOf: (tile: MapTile) => GridTile | undefined;
}
