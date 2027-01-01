import {
  Bounds,
  type Coords,
  type LatLngExpression,
  Layer,
  type LayerEventMap,
  type LayerOptions,
  type LeafletEvent,
  type LeafletMap,
  TileLayer,
  Util,
} from "leaflet";
import { featureOf, type LayerFeature, tileAt } from "../feature-info.js";
import { isRecord } from "../is-record.js";
import { boxOf, gridAt, levelsOf, projectedPlace, scaleAt, wkidOfMap } from "./grid.js";
import {
  drawnAt,
  idsOf,
  loadImage,
  loadJson,
  type Parameters,
  type ServiceInfo,
  serviceInfo,
  serviceUrl,
} from "./service.js";
import { type ImageRequest, ViewImage } from "./view-image.js";

export interface ArcGISMapLayerOptions extends LayerOptions {
  /** The layers of the service to show, by id or name, separated by commas. */
  layers?: string | undefined;
  format?: string;
  transparent?: boolean;
  /** Other parameters of the requests. */
  params?: Parameters | undefined;
  opacity?: number;
  zIndex?: number;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
}

/** What to ask about a place. */
export interface IdentifyOptions {
  readonly queryLayers?: string | undefined;
  readonly tolerance?: number | undefined;
}

/** The events of the layer, beside those of each layer. */
interface ServiceEvents {
  error: LeafletEvent & { readonly error: unknown };
  loading: LeafletEvent;
  load: LeafletEvent;
}

/** How large the map around a click is, in pixels. */
const CLICK_MAP_SIZE = 101;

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
 * A map service of ArcGIS: its tiles if they fit to the map, or else one image of all that the map
 * shows. What it is made of is known when the server has described the service.
 */
export class ArcGISMapLayer extends Layer<ArcGISMapLayerOptions, LayerEventMap & ServiceEvents> {
  static override defaultOptions = {
    format: "png32",
    transparent: true,
    opacity: 1,
    // That of tiles.
    zIndex: 1,
  };

  readonly #url: string;
  /** Has the place of the layer in its pane before there is something to show. */
  readonly #container = document.createElement("div");
  #map: LeafletMap | undefined;
  #describing: AbortController | undefined;
  #info: ServiceInfo | undefined;
  /** The ids in the option `layers`, if it is there. */
  #ids: readonly number[] | undefined;
  #shown: ServiceTiles | ViewImage | undefined;

  constructor(url: string, options: ArcGISMapLayerOptions) {
    super();
    Util.setOptions(this, options);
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

  /** Changes options, and shows what is different. */
  update(options: ArcGISMapLayerOptions): void {
    Util.setOptions(this, options);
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
    const { layers, params } = this.options;
    try {
      this.#ids = layers === undefined ? undefined : idsOf(info, layers);
      const levels =
        info.tiles && layers === undefined && params === undefined
          ? levelsOf(map, info.tiles)
          : new Map<number, number>();
      if (this.#ids?.length === 0) {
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
    const { format, transparent, params } = this.options;
    return serviceUrl(this.#url, "/export", {
      bbox: boxOf(map, area, zoom),
      bboxSR: wkid,
      imageSR: wkid,
      size: [size.x, size.y].map((length) => Math.max(1, Math.round(length * part))).join(","),
      dpi: Math.round(96 * pixelRatio * part),
      format: format ?? "png32",
      transparent: transparent ?? true,
      ...(this.#ids && { layers: `show:${this.#ids.join(",")}` }),
      f: "image",
      ...params,
    });
  }

  // What is where --------------------------------------------------------------

  /** The zoom that a place is shown at, which for tiles can be another one than that of the map. */
  #zoomAt(map: LeafletMap, latLng: LatLngExpression): number | undefined {
    if (this.#shown instanceof ServiceTiles) {
      return tileAt(this.#shown, map, latLng)?.coords.z;
    }
    const zoom = map.getZoom();
    return this.#shown && this.#isShownAt(zoom) ? zoom : undefined;
  }

  /** The layers to ask, as the server wants them, or `undefined` for none. */
  #layersToAsk(info: ServiceInfo, queryLayers: string, scale: number): string | undefined {
    const isByName = queryLayers !== "visible" && queryLayers !== "top";
    if (!isByName && !this.#ids) {
      return "visible";
    }
    // `visible` is what the service shows when it is not told what to show.
    const ids = isByName ? idsOf(info, queryLayers) : drawnAt(info, this.#ids ?? [], scale);
    return ids.length === 0 ? undefined : `all:${ids.join(",")}`;
  }

  /**
   * Asks the server what is at a place.
   *
   * @returns The features, or `undefined` when nothing is shown there or the service cannot say.
   */
  askFeatures(
    latLng: LatLngExpression,
    { queryLayers = "visible", tolerance = 3 }: IdentifyOptions,
    signal: AbortSignal | undefined,
  ): Promise<readonly LayerFeature[]> | undefined {
    const map = this.#map;
    const info = this.#info;
    const zoom = map && this.#zoomAt(map, latLng);
    if (!map || !info?.canIdentify || zoom === undefined) {
      return undefined;
    }
    const layers = this.#layersToAsk(info, queryLayers, scaleAt(map, zoom));
    if (layers === undefined) {
      return undefined;
    }
    const point = projectedPlace(map, map.wrapLatLng(latLng));
    const { resolution } = gridAt(map, zoom);
    const half = (CLICK_MAP_SIZE / 2) * resolution;
    const around = new Bounds(point.subtract([half, half]), point.add([half, half]));
    const url = serviceUrl(this.#url, "/identify", {
      geometry: `${point.x},${point.y}`,
      geometryType: "esriGeometryPoint",
      sr: wkidOfMap(map),
      mapExtent: [around.min.x, around.min.y, around.max.x, around.max.y].join(","),
      imageDisplay: `${CLICK_MAP_SIZE},${CLICK_MAP_SIZE},96`,
      tolerance,
      layers,
      returnGeometry: true,
      // Coastlines and the like can be very long. More than a pixel is not seen.
      maxAllowableOffset: resolution,
      returnFieldName: true,
      returnUnformattedValues: true,
      f: "json",
      ...this.options.params,
    });
    return loadJson(url, signal).then(({ results }) => {
      const found = Array.isArray(results) ? results.filter(isRecord) : [];
      const top = found[0]?.["layerId"];
      return found
        .filter(({ layerId }) => queryLayers !== "top" || layerId === top)
        .map(featureOfResult);
    });
  }
}

/** The names that the id of a feature most often has. */
const ID_NAME = /^(objectid|fid|oid)$/i;

function featureOfResult(result: Readonly<Record<string, unknown>>): LayerFeature {
  const { layerName, attributes } = result;
  const properties = isRecord(attributes) ? attributes : {};
  const [, id] = Object.entries(properties).find(([name]) => ID_NAME.test(name)) ?? [];
  return featureOf({
    layer: typeof layerName === "string" ? layerName : undefined,
    id: typeof id === "string" || typeof id === "number" ? id : undefined,
    properties,
    source: result,
  });
}
