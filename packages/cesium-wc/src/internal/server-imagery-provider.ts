import {
  type Box,
  DEGREES,
  type LayerFeature,
  type PartOfImage,
  type ReadInfo,
  WEB_MERCATOR,
} from "@mapez/client-core";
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

/** What to ask a server. */
export interface Question {
  readonly infoFormat: string | undefined;
  readonly queryLayers: readonly string[] | undefined;
  readonly featureCount: number | undefined;
  readonly readInfo: ReadInfo | undefined;
  readonly signal: AbortSignal | undefined;
}

/** The features of a server, or `undefined` at once when it cannot say any. */
export type Answer = Promise<readonly LayerFeature[]> | undefined;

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
  /** Asks what is at a place in an image. */
  readonly ask: (tile: GlobeTile, at: PartOfImage, question: Question) => Answer;
}

const schemeOf = (crs: GlobeCrs): TilingScheme =>
  crs === "EPSG:3857" ? new WebMercatorTilingScheme() : new GeographicTilingScheme();

/** How CesiumJS loads the images of its own providers. */
const AS_TEXTURE = { preferImageBitmap: true, flipY: true };

let nothing: HTMLCanvasElement | undefined;

/** An image without anything in it. CesiumJS would ask again and again for one that is missing. */
function emptyImage(): HTMLCanvasElement {
  if (!nothing) {
    nothing = document.createElement("canvas");
    nothing.width = 1;
    nothing.height = 1;
  }
  return nothing;
}

/** Shows images by their addresses, and knows how to ask about them. */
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

  override requestImage(
    x: number,
    y: number,
    level: number,
    request?: Request,
  ): Promise<ImageryTypes> | undefined {
    try {
      const url = this.#tiles.urlOf({ x, y, level });
      return url === undefined
        ? Promise.resolve(emptyImage())
        : new Resource({ url, parseUrl: false, ...(request && { request }) }).fetchImage(
            AS_TEXTURE,
          );
    } catch (error) {
      // CesiumJS asks while it draws, and would stop for good.
      return Promise.reject(error);
    }
  }

  /** Asks what is at a place in a tile, or gives `undefined` where the server has no image. */
  ask(tile: GlobeTile, at: PartOfImage, question: Question): Answer {
    return this.#tiles.urlOf(tile) === undefined ? undefined : this.#tiles.ask(tile, at, question);
  }
}

/** What the image of a tile shows, in the units of its reference system. */
export function boxOf(crs: GlobeCrs, { x, y, level }: GlobeTile): Box {
  // CesiumJS converts it from radians, which would give each server numbers with many digits.
  const { corner, resolution } = (crs === "EPSG:3857" ? WEB_MERCATOR : DEGREES).at(level);
  const size = 256 * resolution;
  const [west, north] = [corner[0] + x * size, corner[1] - y * size];
  return [west, north - size, west + size, north];
}
