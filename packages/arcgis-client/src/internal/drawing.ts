import {
  type FittingTiles,
  fittingGrid,
  type GridTile,
  type MapGrid,
  type RequestParameters,
  type ShownImage,
} from "@mapez/client-core";
import type { ArcGISOptions, ArcGISService } from "../types.js";
import { loadJson, serviceUrl } from "./requests.js";

/**
 * The number that ArcGIS has for a reference system.
 *
 * @param crs - The name of the system, such as `EPSG:3857`.
 * @returns The number, such as `3857`.
 * @throws When the system has no EPSG code. ArcGIS cannot draw a map in it.
 */
export function wkidOf(crs: string): number {
  const wkid = Number(/^EPSG:(\d+)$/.exec(crs)?.[1]);
  if (Number.isNaN(wkid)) {
    throw new Error("ArcGIS needs a map whose reference system has an EPSG code");
  }
  return wkid;
}

/** What a map shows of a service of ArcGIS: an {@link ArcGISMap} or an {@link ArcGISImage}. */
export abstract class ArcGISDrawing {
  /** The service. */
  readonly service: ArcGISService;
  /**
   * What shows it: the ready-made tiles if they have what is asked for, or an image of a part of the
   * map, or nothing. Tiles also have to fit to the map, so use an image when {@link tilesFor} has none.
   */
  abstract readonly shownBy: "nothing" | "image" | "tiles";
  readonly #params: RequestParameters | undefined;

  constructor(service: ArcGISService, { params }: ArcGISOptions) {
    this.service = service;
    this.#params = params;
  }

  /**
   * The end of the address of images, and their parameters beside their place and size.
   *
   * @internal
   */
  protected abstract imageOf(dotsPerInch: number): {
    readonly path: string;
    readonly parameters: RequestParameters;
  };

  /**
   * Finds the ready-made tiles that fit to a map.
   *
   * @param map - The grid of the map, such as `WEB_MERCATOR` of `@mapez/client-core`.
   * @returns The tiles, or `undefined` when there are none or they do not have what is asked for.
   */
  tilesFor(map: MapGrid): FittingTiles | undefined {
    const { tiles } = this.service;
    return this.shownBy === "tiles" && tiles ? fittingGrid(map, [tiles])?.tiles : undefined;
  }

  /**
   * The address of a ready-made tile.
   *
   * @param tile - The tile, as `tileOf` of {@link tilesFor} gives it.
   * @returns The address, for an image or for {@link loadFile}.
   */
  tileUrl({ level, column, row }: GridTile): string {
    return serviceUrl(this.service.url, `/tile/${level.id}/${row}/${column}`, {});
  }

  /**
   * The address of an image of a part of the map.
   *
   * @param image - What it shows, and its size on the page.
   * @param pixelRatio - How many pixels of the screen there are for one of the page. By default `1`. The
   * image has fewer when the server cannot give as many.
   * @returns The address, for an image or for {@link loadImage}.
   * @throws When the reference system has no EPSG code.
   */
  imageUrl({ crs, box, width, height }: ShownImage, pixelRatio = 1): string {
    const wkid = wkidOf(crs);
    const size = [width * pixelRatio, height * pixelRatio];
    // A larger image would be of another shape than what it is for.
    const part = Math.min(1, ...this.service.maxSize.map((most, side) => most / (size[side] ?? 1)));
    const { path, parameters } = this.imageOf(Math.round(96 * pixelRatio * part));
    return serviceUrl(this.service.url, path, {
      bbox: box.join(","),
      bboxSR: wkid,
      imageSR: wkid,
      size: size.map((length) => Math.max(1, Math.round(length * part))).join(","),
      ...parameters,
      f: "image",
      ...this.#params,
    });
  }

  /**
   * Asks the service what is at a place.
   *
   * @internal
   */
  protected identify(
    parameters: RequestParameters,
    signal: AbortSignal | undefined,
  ): Promise<Readonly<Record<string, unknown>>> {
    const all = { ...parameters, f: "json", ...this.#params };
    return loadJson(serviceUrl(this.service.url, "/identify", all), signal);
  }
}
