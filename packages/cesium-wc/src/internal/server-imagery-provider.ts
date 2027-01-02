import { type Box, DEGREES, type MapGrid, WEB_MERCATOR } from "@mapez/client-core";
import {
  Credit,
  GeographicTilingScheme,
  type ImageryTypes,
  type Request,
  Resource,
  type TilingScheme,
  UrlTemplateImageryProvider,
  WebMercatorTilingScheme,
} from "cesium";
import { type Bounds, rectangleOf } from "./rectangle.js";

/** The reference systems that CesiumJS has tiles of. */
export type GlobeCrs = "EPSG:3857" | "EPSG:4326" | "CRS:84";

/** A tile of the globe, by its column, its row from the north and its level. */
export interface GlobeTile {
  readonly x: number;
  readonly y: number;
  readonly level: number;
}

/** The images of a server for the tiles of the globe. */
export interface ServerTiles {
  /** The address of the server. */
  readonly url: string;
  readonly crs: GlobeCrs;
  /** How many pixels wide and high a tile is. */
  readonly tileSize: number;
  /** The last level that has images. */
  readonly maxLevel: number | undefined;
  readonly bounds: Bounds | undefined;
  /** Where the images are from, as HTML. */
  readonly attribution: string | undefined;
  /** The address of an image, or `undefined` where the server has none. */
  readonly urlOf: (tile: GlobeTile) => string | undefined;
}

const schemeOf = (crs: GlobeCrs): TilingScheme =>
  crs === "EPSG:3857" ? new WebMercatorTilingScheme() : new GeographicTilingScheme();

/** How CesiumJS loads the images of its own providers. */
const AS_TEXTURE = { preferImageBitmap: true, flipY: true };

let nothing: HTMLCanvasElement | undefined;

/** An image without anything in it. CesiumJS would ask again and again for one that is missing. */
export function emptyImage(): HTMLCanvasElement {
  if (!nothing) {
    nothing = document.createElement("canvas");
    nothing.width = 1;
    nothing.height = 1;
  }
  return nothing;
}

/** Shows images by their addresses. */
export class ServerImageryProvider extends UrlTemplateImageryProvider {
  readonly #tiles: ServerTiles;

  constructor(tiles: ServerTiles) {
    const { url, crs, tileSize, maxLevel, bounds, attribution } = tiles;
    super({
      url,
      tilingScheme: schemeOf(crs),
      tileWidth: tileSize,
      tileHeight: tileSize,
      ...(maxLevel !== undefined && { maximumLevel: maxLevel }),
      ...(bounds && { rectangle: rectangleOf(bounds) }),
      ...(attribution !== undefined && { credit: new Credit(attribution, true) }),
    });
    this.#tiles = tiles;
  }

  get crs(): GlobeCrs {
    return this.#tiles.crs;
  }

  /** Whether the server has an image of a tile. */
  hasImageOf(tile: GlobeTile): boolean {
    return this.#tiles.urlOf(tile) !== undefined;
  }

  override requestImage(
    x: number,
    y: number,
    level: number,
    request?: Request,
  ): Promise<ImageryTypes> | undefined {
    try {
      const url = this.#tiles.urlOf({ x, y, level });
      return url === undefined ? Promise.resolve(emptyImage()) : this.loadImage(url, request);
    } catch (error) {
      // CesiumJS asks while it draws, and would stop for good.
      return Promise.reject(error);
    }
  }

  /** Loads an image, or gives `undefined` when there are too many at once. CesiumJS asks again then. */
  protected loadImage(
    url: string,
    request: Request | undefined,
  ): Promise<ImageryTypes> | undefined {
    const image = new Resource({ url, parseUrl: false, ...(request && { request }) });
    return image.fetchImage(AS_TEXTURE);
  }
}

/** The grid that the tiles of a reference system have. */
export const gridOf = (crs: GlobeCrs): MapGrid => (crs === "EPSG:3857" ? WEB_MERCATOR : DEGREES);

/**
 * How many levels CesiumJS has tiles of a size before those of 256 pixels, which grids are in. Or
 * `undefined` for tiles that it cannot have.
 */
export function levelsBefore([width, height]: readonly [width: number, height: number]):
  | number
  | undefined {
  const levels = Math.log2(width / 256);
  return width === height && Number.isInteger(levels) ? levels : undefined;
}

/** What the image of a tile shows, in the units of its reference system. */
export function boxOf(crs: GlobeCrs, { x, y, level }: GlobeTile): Box {
  // CesiumJS converts it from radians, which would give each server numbers with many digits.
  const { corner, resolution } = gridOf(crs).at(level);
  const size = 256 * resolution;
  const [west, north] = [corner[0] + x * size, corner[1] - y * size];
  return [west, north - size, west + size, north];
}
