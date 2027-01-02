import { type Box, featuresOfContent, type LayerFeature } from "@mapez/client-core";
import {
  Bounds,
  type Coords,
  GridLayer,
  type GridLayerOptions,
  type LatLngExpression,
  type LeafletMap,
} from "leaflet";
import { type FeatureInfoOptions, tileAt, type TilePoint } from "./feature-info.js";
import { boxAt } from "./map-grid.js";

/** The layers that are drawn, and their styles. */
export interface WorkerLayerParams {
  /** The names of the layers, the first at the bottom. */
  readonly layers: readonly string[];
  /** The name of a style for each layer. An empty one is the default style. */
  readonly styles?: readonly string[];
}

/** What an image of an area of the page shows. */
export interface View {
  /** The reference system of the map, such as `EPSG:3857`. */
  readonly crs: string;
  /** The box that the image shows, in `crs`. */
  readonly bbox: Box;
  /** The width of the image, in its pixels. */
  readonly width: number;
  /** The height of the image, in its pixels. */
  readonly height: number;
  /** How many pixels of the image there are for one of the page. */
  readonly pixelRatio: number;
}

/** What to ask about a place. */
export interface InfoQuestion {
  readonly infoFormat: string;
  readonly featureCount?: number;
  readonly queryLayers?: readonly string[];
  readonly signal?: AbortSignal;
}

/** What one layer has at a place. */
export interface InfoAnswer {
  readonly layer: string;
  readonly content: unknown;
}

/** A box in one reference system. */
interface AreaInCrs {
  readonly crs: string;
  readonly bbox: Box;
}

/** Where the images of a layer are not right any more. Without a box, it is the whole layer. */
export interface OutdatedArea extends Partial<AreaInCrs> {
  /** The area in several reference systems, in place of `crs` and `bbox`. */
  readonly areas?: readonly AreaInCrs[];
}

/**
 * The events that clients of a worker have. The types of the clients are here and not taken from
 * `@map-worker/*`, since apps without these layers do not have those packages.
 */
export interface WorkerEvents {
  /**
   * Listens to images that are not right any more.
   *
   * @returns What ends it.
   */
  on(type: "outdated", listener: (area: OutdatedArea) => void): () => void;
  /**
   * Listens to changes of the layers that there are.
   *
   * @returns What ends it.
   */
  on(type: "capabilities", listener: () => void): () => void;
}

interface Tile {
  readonly canvas: HTMLCanvasElement;
  readonly view: View;
  readonly unloaded: AbortController;
  /** Tells Leaflet that the tile is ready, or why it is not. */
  readonly done: (error?: unknown) => void;
  readonly coords: Coords;
  /** Whether an image was shown on it. */
  shown: boolean;
  drawing: boolean;
  /** Whether it got outdated while it was drawn. */
  again: boolean;
}

/** Whether an area can be in a view. It is taken as such when it has no box in the CRS of the view. */
function overlaps({ crs, bbox }: View, area: OutdatedArea): boolean {
  // Since 0.19, map-worker can give `areas`, in several CRSs, in place of one `crs` and `bbox`.
  const areas: readonly Partial<AreaInCrs>[] = area.areas ?? [area];
  const boxes = areas.flatMap((one) => (one.crs === crs && one.bbox ? [one.bbox] : []));
  return (
    boxes.length === 0 ||
    boxes.some(
      ([west, south, east, north]) =>
        west <= bbox[2] && bbox[0] <= east && south <= bbox[3] && bbox[1] <= north,
    )
  );
}

function show(tile: Tile, image: ImageBitmap): void {
  const { canvas, view } = tile;
  canvas.width = view.width;
  canvas.height = view.height;
  canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(image);
  if (!tile.shown) {
    tile.shown = true;
    tile.done();
  }
}

/** A grid of tiles that a server in a web worker draws. */
export abstract class WorkerLayer extends GridLayer {
  readonly #events: WorkerEvents;
  #params: WorkerLayerParams;
  #map: LeafletMap | undefined;
  #tiles = new Map<HTMLElement, Tile>();
  #stop: readonly (() => void)[] = [];

  constructor(events: WorkerEvents, params: WorkerLayerParams, options: Partial<GridLayerOptions>) {
    super(options);
    this.#events = events;
    this.#params = params;
    this.on("tileunload", ({ tile }) => {
      this.#tiles.get(tile)?.unloaded.abort();
      this.#tiles.delete(tile);
    });
  }

  /**
   * Asks the worker for the image of a tile.
   *
   * @returns The image, or `undefined` when there is no such tile.
   */
  protected abstract load(
    coords: Coords,
    view: View,
    signal: AbortSignal,
  ): Promise<ImageBitmap> | undefined;

  /**
   * Asks the worker what is at a place of a tile.
   *
   * @returns The answers, or `undefined` when there is no such tile or the client cannot say.
   */
  protected abstract ask(
    place: TilePoint,
    view: View,
    question: InfoQuestion,
  ): Promise<readonly InfoAnswer[]> | undefined;

  protected get params(): WorkerLayerParams {
    return this.#params;
  }

  /** The map, while the layer is on one. */
  protected get map(): LeafletMap | undefined {
    return this.#map;
  }

  /** Draws other layers or styles, on the tiles that there are. */
  setParams(params: Partial<WorkerLayerParams>): void {
    this.#params = { ...this.#params, ...params };
    this.#refresh();
  }

  override onAdd(map: LeafletMap): void {
    this.#map = map;
    // The area can be of a layer inside of one that is shown, which only the server knows. So the
    // name is not looked at: an image that is still right comes from the cache of the server.
    this.#stop = [
      this.#events.on("outdated", (area) => this.#refresh((view) => overlaps(view, area))),
      this.#events.on("capabilities", () => this.#refresh()),
    ];
    super.onAdd(map);
  }

  override onRemove(map: LeafletMap): void {
    super.onRemove(map);
    for (const stop of this.#stop) {
      stop();
    }
    this.#stop = [];
    this.#map = undefined;
  }

  override createTile(coords: Coords, done: (error?: unknown, tile?: HTMLElement) => void) {
    const canvas = document.createElement("canvas");
    canvas.classList.add("leaflet-tile");
    const tile: Tile = {
      canvas,
      view: this.#tileView(coords),
      unloaded: new AbortController(),
      done: (error) => done(error, canvas),
      coords,
      shown: false,
      drawing: false,
      again: false,
    };
    this.#tiles.set(canvas, tile);
    void this.#draw(tile);
    return canvas;
  }

  /**
   * Asks the worker what is at a place, as the tile there shows it.
   *
   * @returns The features, or `undefined` when the layer has no tile there or the client cannot say.
   */
  askFeatures(
    latLng: LatLngExpression,
    { infoFormat, queryLayers, featureCount }: FeatureInfoOptions,
    signal: AbortSignal | undefined,
  ): Promise<readonly LayerFeature[]> | undefined {
    const place = this.#map && tileAt(this, this.#map, latLng);
    return (
      place &&
      this.ask(place, this.#tileView(place.coords), {
        infoFormat: infoFormat ?? "application/geo+json",
        featureCount: featureCount ?? 10,
        ...(queryLayers !== undefined && { queryLayers: queryLayers.split(",") }),
        ...(signal && { signal }),
      })?.then((answers) =>
        answers.flatMap(({ layer, content }) => featuresOfContent(content, layer)),
      )
    );
  }

  #tileView(coords: Coords): View {
    const size = this.getTileSize();
    const northWest = coords.scaleBy(size);
    return this.viewOf(new Bounds(northWest, northWest.add(size)), coords.z, devicePixelRatio);
  }

  /** What an image of an area of the page shows. */
  protected viewOf(area: Bounds, zoom: number, pixelRatio: number): View {
    const crs = this.#map?.options.crs;
    if (!crs?.code) {
      throw new Error("The layer needs a map whose CRS has a code");
    }
    const size = area.getSize().multiplyBy(pixelRatio).round();
    return {
      crs: crs.code,
      bbox: boxAt(crs, area, zoom),
      width: size.x,
      height: size.y,
      pixelRatio,
    };
  }

  #refresh(isOutdated: (view: View) => boolean = () => true): void {
    for (const tile of this.#tiles.values()) {
      if (isOutdated(tile.view)) {
        void this.#draw(tile);
      }
    }
  }

  /** Draws a tile. One that is being drawn is drawn once more after that, so it always gets done. */
  async #draw(tile: Tile): Promise<void> {
    if (tile.drawing) {
      tile.again = true;
      return;
    }
    tile.drawing = true;
    tile.again = false;
    const { coords, view, unloaded } = tile;
    const { signal } = unloaded;
    const answer: { readonly image?: ImageBitmap; readonly error?: unknown } = await (this.load(
      coords,
      view,
      signal,
    )?.then(
      (image) => ({ image }),
      (error: unknown) => ({ error }),
    ) ?? {});
    tile.drawing = false;
    if (signal.aborted) {
      answer.image?.close();
      return;
    }
    if (answer.image) {
      show(tile, answer.image);
    } else if (tile.shown && "error" in answer) {
      this.fire("tileerror", { error: answer.error, tile: tile.canvas, coords });
    } else {
      // Without an error, there is nothing to show.
      tile.done(answer.error);
    }
    if (tile.again) {
      void this.#draw(tile);
    }
  }
}
