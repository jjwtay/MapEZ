import {
  type FittingTiles,
  fittingGrid,
  isSameCrs,
  misfit,
  pixelAt,
  type TileGrid,
} from "@mapez/client-core";
import { type Coords, type GridLayerOptions, type LeafletMap, Point } from "leaflet";
import type { TilePoint } from "./feature-info.js";
import { gridOf } from "./map-grid.js";
import { reportError } from "./report-error.js";
import {
  type InfoAnswer,
  type InfoQuestion,
  type View,
  type WorkerEvents,
  WorkerLayer,
  type WorkerLayerParams,
} from "./worker-layer.js";

/** A tile of a grid: by the zoom of the map, or by the `id` of a level. */
type Tile =
  | { readonly z: number; readonly x: number; readonly y: number }
  | { readonly level: string; readonly column: number; readonly row: number };

/** Which tile to draw, and how. */
type TileOptions = WorkerLayerParams &
  Tile & {
    /** The `id` of the grid. Without it, it is that of the layers. */
    readonly grid?: string;
    /** How many pixels of the image there are for one of the page. */
    readonly pixelRatio: number;
  };

/** What the layer needs of a client. That of `@map-worker/wmts` has it. */
export interface WMTSWorkerLayerClient extends WorkerEvents {
  /** Draws a tile. */
  getTile(options: TileOptions & { readonly signal?: AbortSignal }): Promise<ImageBitmap>;
  /** Says what each layer has at a pixel of a tile, the topmost first. Only clicks need it. */
  getFeatureInfo?(
    options: TileOptions & InfoQuestion & { readonly i: number; readonly j: number },
  ): Promise<readonly InfoAnswer[]>;
}

/** A grid of tiles that a WMTS server in a web worker draws. */
export class WMTSWorkerLayer extends WorkerLayer {
  readonly #client: WMTSWorkerLayerClient;
  readonly #grid: string | TileGrid | undefined;
  #fitting: FittingTiles | undefined;

  constructor(
    client: WMTSWorkerLayerClient,
    grid: string | TileGrid | undefined,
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
  #fit(map: LeafletMap, grid: TileGrid): void {
    const { options } = this;
    const own = gridOf(map);
    this.#fitting = fittingGrid(own, [grid])?.tiles;
    if (!this.#fitting) {
      reportError(this, misfit(own, this.params.layers.join(","), [grid]));
      return;
    }
    const { tileSize, minZoom, maxZoom } = this.#fitting;
    options.tileSize = new Point(...tileSize);
    options.minZoom = Math.max(options.minZoom, minZoom);
    options.maxNativeZoom = Math.min(options.maxNativeZoom ?? Infinity, maxZoom);
  }

  /** What to ask for a tile, if there is one. */
  #tileOf({ x, y, z }: Coords, pixelRatio: number): TileOptions | undefined {
    const common = { ...this.params, pixelRatio };
    const grid = this.#grid;
    if (typeof grid === "object") {
      const { level, column, row } = this.#fitting?.tileOf({ x, y, z }) ?? {};
      return level && column !== undefined && row !== undefined
        ? { ...common, grid: grid.id, level: level.id, column, row }
        : undefined;
    }
    // In web mercator, a zoom of WMTS is that at which one tile is the world.
    const isWebMercator = isSameCrs(this.map?.options.crs?.code, "EPSG:3857");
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
        i: (pixelAt(at[0], width) + 0.5) / pixelRatio,
        j: (pixelAt(at[1], height) + 0.5) / pixelRatio,
        ...question,
      })
    );
  }
}
