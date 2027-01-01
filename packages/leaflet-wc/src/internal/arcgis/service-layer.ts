import {
  type Coords,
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
import { tileAt } from "../feature-info.js";
import { boxOf, gridAt, levelsOf, projectedPlace, wkidOfMap } from "./grid.js";
import {
  loadImage,
  loadJson,
  type Parameters,
  type ServiceInfo,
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
}

/** The events of the layer, beside those of each layer. */
interface ServiceEvents {
  error: LeafletEvent & { readonly error: unknown };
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

/** The ready-made tiles of a service. */
class ServiceTiles extends TileLayer {
  readonly #urlOf: (coords: Coords) => string;

  constructor(
    urlOf: (coords: Coords) => string,
    options: ConstructorParameters<typeof TileLayer>[1],
  ) {
    super("", options);
    this.#urlOf = urlOf;
  }

  /** Does not limit the zoom of the map, which would move it when the server answers. */
  override beforeAdd(): void {}

  override getTileUrl(coords: Coords): string {
    return this.#urlOf(coords);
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

  constructor(url: string, options: O) {
    super();
    Util.setOptions<O>(this, options);
    this.#url = url;
    this.#container.classList.add("leaflet-layer");
    this.#container.style.pointerEvents = "none";
    this.#style();
  }

  getContainer(): HTMLElement {
    return this.#container;
  }

  override onAdd(map: LeafletMap): void {
    this.#map = map;
    this.getPane()?.append(this.#container);
    void this.#start();
  }

  override onRemove(): void {
    this.#describing?.abort();
    this.#clear();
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

  #report(error: unknown): void {
    if (this.listens("error", true)) {
      this.fire("error", { error }, true);
    } else {
      console.error(error);
    }
  }

  // What is shown --------------------------------------------------------------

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
        this.#report(error);
      }
    }
  }

  #clear(): void {
    const shown = this.#shown;
    this.#shown = undefined;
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
      const levels =
        kind === "tiles" && info.tiles ? levelsOf(map, info.tiles) : new Map<number, number>();
      if (kind === "nothing") {
        this.#clear();
      } else if (levels.size > 0) {
        this.#clear();
        this.#shown = this.#tiles(info, levels).addTo(map);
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
      this.#report(error);
    }
  }

  /** The source of the data, as HTML. */
  #attribution({ copyright }: ServiceInfo): string {
    const text = document.createElement("span");
    text.textContent = copyright;
    return this.options.attribution ?? text.innerHTML;
  }

  #tiles(info: ServiceInfo, levels: ReadonlyMap<number, number>): ServiceTiles {
    const zooms = [...levels.keys()];
    const { minZoom = 0, maxZoom = Infinity } = this.options;
    const tiles = new ServiceTiles(
      ({ x, y, z }) => serviceUrl(this.#url, `/tile/${levels.get(z)}/${y}/${x}`, {}),
      {
        tileSize: info.tiles?.size ?? 256,
        attribution: this.#attribution(info),
        // Tiles for what is further away would be many, so there are none.
        minZoom: Math.max(minZoom, ...zooms.slice(0, 1)),
        maxZoom,
        maxNativeZoom: Math.max(...zooms),
      },
    );
    for (const type of ["loading", "load"] as const) {
      tiles.on(type, () => this.fire(type));
    }
    return placeIn(tiles, this.#container);
  }

  #image(info: ServiceInfo): ViewImage {
    const image = new ViewImage({
      attribution: this.#attribution(info),
      urlOf: (request) => this.#imageUrl(info, request),
      load: loadImage,
      onLoading: () => this.fire("loading"),
      onLoad: () => this.fire("load"),
      onError: (error) => this.#report(error),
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
      bbox: boxOf(map, area, zoom),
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
    return { info, map, zoom, point, wkid: wkidOfMap(map), ...gridAt(map, zoom) };
  }

  /** Asks the service something. */
  protected ask(
    path: string,
    parameters: Parameters,
    signal: AbortSignal | undefined,
  ): Promise<Readonly<Record<string, unknown>>> {
    const url = serviceUrl(this.#url, path, { ...parameters, f: "json", ...this.options.params });
    return loadJson(url, signal);
  }
}
