import {
  type Coords,
  type DoneCallback,
  type LatLngExpression,
  Layer,
  type LayerEventMap,
  type LayerOptions,
  type LeafletEvent,
  type LeafletMap,
  type Point,
  TileLayer,
  Util,
} from "leaflet";
import { emptyTile } from "../empty-tile.js";
import { tileAt } from "../feature-info.js";
import { boxAt, crsOf, type FittingTiles, fittingTiles, gridAt } from "../map-grid.js";
import { type LoginReason, loginsOfPage } from "../logins/logins.js";
import { RefusedError } from "../logins/request.js";
import { makeReadable } from "../readable-tiles.js";
import { type ErrorEvents, reportError } from "../report-error.js";
import { projectedPlace, wkidOfMap } from "./grid.js";
import {
  loadFile,
  loadImage,
  loadJson,
  type Parameters,
  type ServiceInfo,
  type ServiceLevel,
  serviceInfo,
  serviceUrl,
} from "./service.js";
import { type ImageRequest, ViewImage } from "./view-image.js";

export interface ServiceLayerOptions extends LayerOptions {
  format?: string;
  /** Other parameters of the requests. */
  params?: Parameters | undefined;
  opacity?: number;
  zIndex?: number;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
  /** How far around an event to look for pixels. With it, the images have to be readable. */
  drawnWithin?: number | undefined;
}

/** The events of the layer, beside those of each layer. */
interface ServiceEvents extends ErrorEvents {
  loading: LeafletEvent;
  load: LeafletEvent;
}

/** A place that the layer shows. */
export interface ShownPlace {
  readonly info: ServiceInfo;
  readonly map: LeafletMap;
  /** The zoom that it is shown at, which for tiles can be another one than that of the map. */
  readonly zoom: number;
  /** The place in the reference system of the map. */
  readonly point: Point;
  /** How large a pixel is there, in the units of that system. */
  readonly resolution: number;
  /** The number of that system. */
  readonly wkid: number;
}

/** Puts what a layer draws in an element of our own, and not in its pane. */
const placeIn = <T extends Layer>(layer: T, container: HTMLElement): T =>
  Object.assign(layer, { getPane: () => container });

/** Shows a file in an image, and waits for it. */
async function showFile(image: HTMLImageElement, file: Blob): Promise<void> {
  const source = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => reject(new Error("The tile is not an image")), {
        once: true,
      });
      image.src = source;
    });
  } finally {
    URL.revokeObjectURL(source);
  }
}

/** The ready-made tiles of a service. */
class ServiceTiles extends TileLayer {
  /** The address of a tile, if the service has one there. */
  readonly #urlOf: (coords: Coords) => string | undefined;
  /** Is told when the server wants a login. */
  readonly #onRefused: (error: RefusedError) => void;
  /** The tiles that are on their way. */
  readonly #loading = new Map<HTMLElement, AbortController>();

  constructor(
    urlOf: (coords: Coords) => string | undefined,
    onRefused: (error: RefusedError) => void,
    options: ConstructorParameters<typeof TileLayer>[1],
  ) {
    super("", options);
    this.#urlOf = urlOf;
    this.#onRefused = onRefused;
    this.on("tileunload", ({ tile }) => this.#loading.get(tile)?.abort());
  }

  /** Does not limit the zoom of the map, which would move it when the server answers. */
  override beforeAdd(): void {}

  override getTileUrl(coords: Coords): string {
    return this.#urlOf(coords) ?? "";
  }

  override createTile(coords: Coords, done: DoneCallback): HTMLElement {
    const url = this.#urlOf(coords);
    if (url === undefined) {
      return emptyTile(done);
    }
    if (!loginsOfPage().find(url)?.access) {
      return super.createTile(coords, done);
    }
    // An image cannot send a login by itself, and it would have a token in its address.
    const tile = document.createElement("img");
    tile.alt = "";
    void this.#load(url, tile, done);
    return tile;
  }

  async #load(url: string, tile: HTMLImageElement, done: DoneCallback): Promise<void> {
    const loading = new AbortController();
    const { signal } = loading;
    this.#loading.set(tile, loading);
    let problem: unknown;
    try {
      await showFile(tile, await loadFile(url, signal));
    } catch (error) {
      problem = error;
    }
    this.#loading.delete(tile);
    // Another tile can be at the place of one that is gone.
    if (signal.aborted) {
      return;
    }
    if (problem instanceof RefusedError) {
      this.#onRefused(problem);
    } else {
      done(problem instanceof Error ? problem : undefined, tile);
    }
  }
}

/**
 * A service of ArcGIS that can be drawn: its tiles if they fit to the map, or else one image of all
 * that the map shows. What it is made of is known when the server has described the service.
 */
export abstract class ServiceLayer<
  O extends ServiceLayerOptions = ServiceLayerOptions,
> extends Layer<O, LayerEventMap & ServiceEvents> {
  readonly #url: string;
  /** Has the place of the layer in its pane before there is something to show. */
  readonly #container = document.createElement("div");
  #map: LeafletMap | undefined;
  #describing: AbortController | undefined;
  #info: ServiceInfo | undefined;
  #shown: ServiceTiles | ViewImage | undefined;
  #refusal: LoginReason | undefined;
  #stopWatching: (() => void) | undefined;
  /** Is told when the server wants a login. Says whether somebody takes care of it. */
  onRefused: ((reason: LoginReason) => boolean) | undefined;

  constructor(url: string, options: O) {
    super();
    Util.setOptions<O>(this, options);
    this.#url = url;
    this.#container.classList.add("leaflet-layer");
    this.#container.style.pointerEvents = "none";
    this.#style();
  }

  /** Why the layer shows nothing, if that is because it needs a login. */
  get refusal(): LoginReason | undefined {
    return this.#refusal;
  }

  getContainer(): HTMLElement {
    return this.#container;
  }

  override onAdd(map: LeafletMap): void {
    this.#map = map;
    this.getPane()?.append(this.#container);
    this.#stopWatching = loginsOfPage().watch(this.#url, () => {
      // Another user can see something else.
      this.#info = undefined;
      this.#stop();
      void this.#start();
    });
    void this.#start();
  }

  override onRemove(): void {
    this.#stopWatching?.();
    this.#stop();
    this.#container.remove();
    this.#map = undefined;
  }

  /**
   * Reads the options that are about what the service has.
   *
   * @returns What they need: nothing, an image, or tiles if there are some that fit.
   */
  protected abstract prepare(info: ServiceInfo): "nothing" | "image" | "tiles";

  /** Where the service has its images. */
  protected abstract readonly imagePath: string;

  /** What to ask for an image, beside its place and its size. */
  protected abstract imageParameters(dotsPerInch: number): Parameters;

  /** Changes options, and shows what is different. */
  set(options: Partial<O>): void {
    Util.setOptions<O>(this, options);
    this.#style();
    if (this.#info && !("opacity" in options || "zIndex" in options)) {
      this.#show(this.#info);
    }
  }

  #style(): void {
    const { opacity, zIndex } = this.options;
    Object.assign(this.#container.style, { opacity: String(opacity), zIndex: String(zIndex) });
  }

  /** Tells that the server wants a login. Says whether somebody takes care of it. */
  #tellRefusal(error: unknown): boolean {
    return error instanceof RefusedError && this.onRefused?.(error.reason) === true;
  }

  /** Has nothing to show any more if the server wants a login, until there is another one. */
  #fail(error: unknown): void {
    if (error instanceof RefusedError) {
      this.#clear();
      this.#refusal = error.reason;
    }
    if (!this.#tellRefusal(error)) {
      reportError(this, error);
    }
  }

  // What is shown --------------------------------------------------------------

  #stop(): void {
    this.#describing?.abort();
    this.#clear();
  }

  async #start(): Promise<void> {
    const describing = new AbortController();
    const { signal } = describing;
    this.#describing = describing;
    try {
      this.#info ??= serviceInfo(await loadJson(serviceUrl(this.#url, "", { f: "json" }), signal));
      if (!signal.aborted) {
        this.#show(this.#info);
      }
    } catch (error) {
      if (!signal.aborted) {
        this.#fail(error);
      }
    }
  }

  #clear(): void {
    const shown = this.#shown;
    this.#shown = undefined;
    this.#refusal = undefined;
    const layer = shown instanceof ViewImage ? shown.layer : shown;
    layer?.remove();
    if (shown instanceof ViewImage) {
      shown.clear();
    }
  }

  /** Shows the tiles or an image, as the options say. */
  #show(info: ServiceInfo): void {
    const map = this.#map;
    if (!map) {
      return;
    }
    try {
      const kind = this.prepare(info);
      const isFitting = kind === "tiles" && info.tiles?.wkid === wkidOfMap(map);
      const tiles = isFitting && fittingTiles(crsOf(map), info.tiles?.levels ?? []);
      if (kind === "nothing") {
        this.#clear();
      } else if (tiles) {
        this.#clear();
        this.#shown = this.#tiles(info, tiles).addTo(map);
      } else if (this.#shown instanceof ViewImage) {
        this.#shown.layer.redraw();
      } else {
        // Throws for a map that cannot have images, which is better now than at each drawing.
        wkidOfMap(map);
        this.#clear();
        this.#shown = this.#image(info);
        this.#shown.layer.addTo(map);
      }
    } catch (error) {
      this.#clear();
      reportError(this, error);
    }
  }

  /** The source of the data, as HTML. */
  #attribution({ copyright }: ServiceInfo): string {
    const text = document.createElement("span");
    text.textContent = copyright;
    return this.options.attribution ?? text.innerHTML;
  }

  #tiles(info: ServiceInfo, fitting: FittingTiles<ServiceLevel>): ServiceTiles {
    const { minZoom = 0, maxZoom = Infinity } = this.options;
    const tiles = new ServiceTiles(
      (coords) => {
        const tile = fitting.tileOf(coords);
        return (
          tile && serviceUrl(this.#url, `/tile/${tile.level.level}/${tile.row}/${tile.column}`, {})
        );
      },
      (error) => this.#fail(error),
      {
        tileSize: fitting.tileSize,
        attribution: this.#attribution(info),
        // Tiles for what is further away would be many, so there are none.
        minZoom: Math.max(minZoom, fitting.minZoom),
        maxZoom,
        maxNativeZoom: fitting.maxZoom,
      },
    );
    if (this.options.drawnWithin !== undefined) {
      makeReadable(tiles);
    }
    for (const type of ["loading", "load"] as const) {
      tiles.on(type, () => this.fire(type));
    }
    return placeIn(tiles, this.#container);
  }

  #image(info: ServiceInfo): ViewImage {
    const image = new ViewImage({
      attribution: this.#attribution(info),
      isRead: this.options.drawnWithin !== undefined,
      urlOf: (request) => this.#imageUrl(info, request),
      load: loadImage,
      onLoading: () => this.fire("loading"),
      onLoad: () => this.fire("load"),
      onError: (error) => this.#fail(error),
    });
    placeIn(image.layer, this.#container);
    // The stylesheet of Leaflet has this only for a canvas that is directly in a pane.
    image.layer.getContainer().style.position = "absolute";
    return image;
  }

  #isShownAt(zoom: number): boolean {
    const { minZoom = -Infinity, maxZoom = Infinity } = this.options;
    return zoom >= minZoom && zoom <= maxZoom;
  }

  #imageUrl(
    { maxSize }: ServiceInfo,
    { map, zoom, area, pixelRatio }: ImageRequest,
  ): string | undefined {
    if (!this.#isShownAt(zoom)) {
      return undefined;
    }
    const size = area.getSize().multiplyBy(pixelRatio);
    // A larger image would be of another shape than what it is for.
    const part = Math.min(1, maxSize.x / size.x, maxSize.y / size.y);
    const wkid = wkidOfMap(map);
    return serviceUrl(this.#url, this.imagePath, {
      bbox: boxAt(crsOf(map), area, zoom).join(","),
      bboxSR: wkid,
      imageSR: wkid,
      size: [size.x, size.y].map((length) => Math.max(1, Math.round(length * part))).join(","),
      format: this.options.format ?? "png",
      ...this.imageParameters(Math.round(96 * pixelRatio * part)),
      f: "image",
      ...this.options.params,
    });
  }

  // What is where --------------------------------------------------------------

  #zoomAt(map: LeafletMap, latLng: LatLngExpression): number | undefined {
    if (this.#shown instanceof ServiceTiles) {
      return tileAt(this.#shown, map, latLng)?.coords.z;
    }
    const zoom = map.getZoom();
    return this.#shown && this.#isShownAt(zoom) ? zoom : undefined;
  }

  /** A place as it is shown, or `undefined` where the layer shows nothing. */
  protected shownAt(latLng: LatLngExpression): ShownPlace | undefined {
    const map = this.#map;
    const info = this.#info;
    const zoom = map && this.#zoomAt(map, latLng);
    if (!map || !info || zoom === undefined) {
      return undefined;
    }
    const point = projectedPlace(map, map.wrapLatLng(latLng));
    return { info, map, zoom, point, wkid: wkidOfMap(map), ...gridAt(crsOf(map), zoom) };
  }

  /** Asks the service something. The answer is empty when it wants a login and somebody was told. */
  protected async ask(
    path: string,
    parameters: Parameters,
    signal: AbortSignal | undefined,
  ): Promise<Readonly<Record<string, unknown>>> {
    const url = serviceUrl(this.#url, path, { ...parameters, f: "json", ...this.options.params });
    try {
      return await loadJson(url, signal);
    } catch (error) {
      // When the login has ended, the whole layer loads again, and tells it if it cannot.
      if (error instanceof RefusedError && (error.reason === "ended" || this.#tellRefusal(error))) {
        return {};
      }
      throw error;
    }
  }
}
