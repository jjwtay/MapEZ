import type { LayersTileOptions, WmtsClient } from "@map-worker/wmts";
import type { Coords, GridLayerOptions, LeafletMap } from "leaflet";
import { pixelAt, type TilePoint } from "./feature-info.js";
import { crsOf, type FittingTiles } from "./map-grid.js";
import { reportError } from "./report-error.js";
import { crsName, fitGrid, type WMTSGrid, type WMTSGridLevel } from "./tile-grids.js";
import {
  type InfoQuestion,
  type View,
  WorkerLayer,
  type WorkerLayerParams,
} from "./worker-layer.js";

/** What the layer needs of a `WmtsClient` of `@map-worker/wmts`: for clicks also `getFeatureInfo`. */
export type WMTSWorkerLayerClient = Pick<WmtsClient, "getTile" | "on"> &
  Partial<Pick<WmtsClient, "getFeatureInfo">>;

/** What to ask for a tile. Without a format, the image is an `ImageBitmap`. */
type TileOptions = LayersTileOptions & { readonly format?: never };

/** A grid of tiles that a WMTS server in a web worker draws. */
export class WMTSWorkerLayer extends WorkerLayer {
  readonly #client: WMTSWorkerLayerClient;
  readonly #grid: string | WMTSGrid | undefined;
  #fitting: FittingTiles<WMTSGridLevel> | undefined;

  constructor(
    client: WMTSWorkerLayerClient,
    grid: string | WMTSGrid | undefined,
    params: WorkerLayerParams,
    options: Partial<GridLayerOptions>,
  ) {
    super(client, params, options);
    this.#client = client;
    this.#grid = grid;
  }

  /** Does not limit the zoom of the map, as other layers whose tiles have zooms of their own. */
  override beforeAdd(): void {}

  override onAdd(map: LeafletMap): void {
    if (typeof this.#grid === "object") {
      this.#fit(map, this.#grid);
    }
    super.onAdd(map);
  }

  /** Takes the zooms and the size of the tiles from the grid. */
  #fit(map: LeafletMap, grid: WMTSGrid): void {
    const { options } = this;
    try {
      const { tiles } = fitGrid(this.params.layers.join(","), crsOf(map), [grid]);
      this.#fitting = tiles;
      options.tileSize = tiles.tileSize;
      options.minZoom = Math.max(options.minZoom, tiles.minZoom);
      options.maxNativeZoom = Math.min(options.maxNativeZoom ?? Infinity, tiles.maxZoom);
    } catch (error) {
      reportError(this, error);
    }
  }

  /** What to ask for a tile, if there is one. */
  #tileOf({ x, y, z }: Coords, pixelRatio: number): TileOptions | undefined {
    const common = { ...this.params, pixelRatio };
    const grid = this.#grid;
    if (typeof grid === "object") {
      const tile = this.#fitting?.tileOf({ x, y, z });
      if (!tile) {
        return undefined;
      }
      const { level, column, row } = tile;
      return column < level.size[0] && row < level.size[1]
        ? { ...common, grid: grid.id, level: level.id, column, row }
        : undefined;
    }
    // In web mercator, a zoom of WMTS is that at which one tile is the world.
    const isWebMercator = crsName(this.map?.options.crs?.code) === "EPSG:3857";
    const offset = isWebMercator ? Math.log2(this.getTileSize().x / 256) : 0;
    return { ...common, ...(grid !== undefined && { grid }), z: z - offset, x, y };
  }

  protected override load(
    coords: Coords,
    { pixelRatio }: View,
    signal: AbortSignal,
  ): Promise<ImageBitmap> | undefined {
    const tile = this.#tileOf(coords, pixelRatio);
    return tile && this.#client.getTile({ ...tile, signal });
  }

  protected override ask(
    { coords, at }: TilePoint,
    { pixelRatio, width, height }: View,
    question: InfoQuestion,
  ) {
    const tile = this.#tileOf(coords, pixelRatio);
    return (
      tile &&
      this.#client.getFeatureInfo?.({
        ...tile,
        // The middle of a pixel of the image, in those of the grid, which can be larger.
        i: (pixelAt(at.x, width) + 0.5) / pixelRatio,
        j: (pixelAt(at.y, height) + 0.5) / pixelRatio,
        ...question,
      })
    );
  }
}
