import type { OutdatedArea } from "@map-worker/core";
import type { GetFeatureInfoOptions, GetMapOptions, WmsClient } from "@map-worker/wms";
import {
  Bounds,
  type Coords,
  GridLayer,
  type GridLayerOptions,
  type LatLngExpression,
  type LeafletMap,
  Point,
} from "leaflet";
import {
  FEATURE_COUNT,
  type FeatureInfoOptions,
  featuresOfContent,
  type LayerFeature,
  pixelAt,
  tileAt,
} from "./feature-info.js";

/** What the layer needs of a `WmsClient` of `@map-worker/wms`: for clicks also `getFeatureInfo`. */
export type WMSWorkerLayerClient = Pick<WmsClient, "getMap" | "on"> &
  Partial<Pick<WmsClient, "getFeatureInfo">>;

/** The layers that are drawn, and their styles. */
export type WMSWorkerLayerParams = Pick<GetMapOptions, "layers" | "styles">;

/** A map around a point, to ask what is there: add an `infoFormat`. */
export type WMSWorkerPointMap = Omit<GetFeatureInfoOptions, "infoFormat">;

type View = Pick<GetMapOptions, "crs" | "bbox" | "width" | "height" | "pixelRatio">;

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

/** How large the map around a point is, in pixels. It is odd, so the point is in the middle of one. */
const POINT_MAP_SIZE = 101;

/** Whether an area can be in a view. It is taken as such when it has no box in the CRS of the view. */
function overlaps({ crs, bbox }: View, area: OutdatedArea): boolean {
  // Since 0.19, map-worker can give `areas`, in several CRSs, in place of one `crs` and `bbox`.
  const areas: readonly Pick<OutdatedArea, "crs" | "bbox">[] = area.areas ?? [area];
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

/** A grid of tiles that a WMS server in a web worker draws. */
export class WMSWorkerLayer extends GridLayer {
  readonly #client: WMSWorkerLayerClient;
  #params: WMSWorkerLayerParams;
  #map: LeafletMap | undefined;
  #tiles = new Map<HTMLElement, Tile>();
  #stop: readonly (() => void)[] = [];

  constructor(
    client: WMSWorkerLayerClient,
    params: WMSWorkerLayerParams,
    options: Partial<GridLayerOptions>,
  ) {
    super(options);
    this.#client = client;
    this.#params = params;
    this.on("tileunload", ({ tile }) => {
      this.#tiles.get(tile)?.unloaded.abort();
      this.#tiles.delete(tile);
    });
  }

  /** Draws other layers or styles, on the tiles that there are. */
  setParams(params: Partial<WMSWorkerLayerParams>): void {
    this.#params = { ...this.#params, ...params };
    this.#refresh();
  }

  override onAdd(map: LeafletMap): void {
    this.#map = map;
    // The area can be of a layer inside of one that is shown, which only the server knows. So the
    // name is not looked at: an image that is still right comes from the cache of the server.
    this.#stop = [
      this.#client.on("outdated", (area) => this.#refresh((view) => overlaps(view, area))),
      this.#client.on("capabilities", () => this.#refresh()),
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

  /** The map around a point as it is shown now, with the pixel of the point. */
  mapAt(latLng: LatLngExpression): WMSWorkerPointMap | undefined {
    const map = this.#map;
    if (!map) {
      return undefined;
    }
    const zoom = map.getZoom();
    const point = map.project(map.wrapLatLng(latLng), zoom);
    const half = new Point(POINT_MAP_SIZE / 2, POINT_MAP_SIZE / 2);
    const middle = Math.floor(POINT_MAP_SIZE / 2);
    return {
      ...this.#params,
      ...this.#view(new Bounds(point.subtract(half), point.add(half)), zoom, 1),
      i: middle,
      j: middle,
    };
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
    const tile = this.#map && tileAt(this, this.#map, latLng);
    if (!tile || !this.#client.getFeatureInfo) {
      return undefined;
    }
    const view = this.#tileView(tile.coords);
    const answer = this.#client.getFeatureInfo({
      ...this.#params,
      ...view,
      i: pixelAt(tile.at.x, view.width),
      j: pixelAt(tile.at.y, view.height),
      infoFormat: infoFormat ?? "application/geo+json",
      featureCount: featureCount ?? FEATURE_COUNT,
      ...(queryLayers !== undefined && { queryLayers: queryLayers.split(",") }),
      ...(signal && { signal }),
    });
    return answer.then(({ answers }) =>
      answers.flatMap(({ layer, content }) => featuresOfContent(content, layer)),
    );
  }

  #tileView(coords: Coords): View {
    const size = this.getTileSize();
    const northWest = coords.scaleBy(size);
    return this.#view(new Bounds(northWest, northWest.add(size)), coords.z, devicePixelRatio);
  }

  /** What an image of an area of the page shows. */
  #view({ min, max }: Bounds, zoom: number, pixelRatio: number): View {
    const map = this.#map;
    const crs = map?.options.crs;
    if (!map || !crs?.code) {
      throw new Error("The layer needs a map whose CRS has a code");
    }
    const corners = new Bounds(
      crs.project(map.unproject(min, zoom)),
      crs.project(map.unproject(max, zoom)),
    );
    return {
      crs: crs.code,
      bbox: [corners.min.x, corners.min.y, corners.max.x, corners.max.y],
      width: Math.round((max.x - min.x) * pixelRatio),
      height: Math.round((max.y - min.y) * pixelRatio),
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
    const { view, unloaded } = tile;
    const { signal } = unloaded;
    const answer = await this.#client.getMap({ ...this.#params, ...view, signal }).then(
      ({ image }) => ({ image }),
      (error: unknown) => ({ error }),
    );
    tile.drawing = false;
    if (signal.aborted) {
      if ("image" in answer) {
        answer.image.close();
      }
      return;
    }
    if ("image" in answer) {
      show(tile, answer.image);
    } else if (tile.shown) {
      this.fire("tileerror", { error: answer.error, tile: tile.canvas, coords: tile.coords });
    } else {
      tile.done(answer.error);
    }
    if (tile.again) {
      void this.#draw(tile);
    }
  }
}
