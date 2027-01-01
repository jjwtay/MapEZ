import { getFeatureInfoUrl, getTileUrl } from "@wmts-ts/request";
import {
  type Coords,
  type DoneCallback,
  type LatLngExpression,
  type LeafletMap,
  TileLayer,
  type TileLayerEventMap,
  type TileLayerOptions,
  Util,
} from "leaflet";
import {
  type FeatureInfoOptions,
  type LayerFeature,
  loadFeatures,
  pixelAt,
  requestOptions,
  tileAt,
  wmsInfoUrl,
} from "../feature-info.js";
import { emptyTile } from "../empty-tile.js";
import { crsOf } from "../map-grid.js";
import { type ErrorEvents, reportError } from "../report-error.js";
import { capabilitiesUrl, chooseTiles, loadCapabilities, type WMTSTiles } from "./service.js";
import type { WMTSOptions } from "./options.js";

/** A tile by the name that the server has for its level. */
interface LevelTile {
  readonly level: string;
  readonly column: number;
  readonly row: number;
}

/** What to ask for a click. */
export interface WMTSInfoOptions extends FeatureInfoOptions {
  /** The address of a WMS that answers in place of the WMTS. */
  readonly wmsUrl?: string | undefined;
}

/** The format to ask for: JSON when there is some, or GML for somebody who reads the answer. */
function infoFormatOf(
  formats: readonly string[],
  { infoFormat, readInfo }: FeatureInfoOptions,
): string | undefined {
  return (
    infoFormat ??
    formats.find((format) => /^application\/(geo\+)?json/i.test(format)) ??
    (readInfo && formats.find((format) => /gml/i.test(format))) ??
    formats[0]
  );
}

/** The tiles of a WMTS server. Which ones there are is known when the server has described itself. */
export class WMTSTileLayer extends TileLayer<TileLayerOptions, TileLayerEventMap & ErrorEvents> {
  readonly #url: string;
  /** The options that are about the tiles, which depend on what the server has too. */
  readonly #given: Partial<TileLayerOptions>;
  #asked: WMTSOptions;
  #map: LeafletMap | undefined;
  /** Has a reference to the description, so that it stays as long as somebody uses it. */
  #description: ReturnType<typeof loadCapabilities> | undefined;
  #isLoading = false;
  #tiles: WMTSTiles | undefined;
  /** How many zooms the tiles are from, for a screen with many pixels. */
  #zoomOffset = 0;

  constructor(url: string, asked: WMTSOptions, options: Partial<TileLayerOptions>) {
    // There are no tiles at any zoom until it is known which ones the server has.
    super("", { ...options, minZoom: Infinity, maxZoom: Infinity });
    this.#url = url;
    this.#given = options;
    this.#asked = asked;
  }

  /** Does not limit the zoom of the map, which would move it when the server answers. */
  override beforeAdd(): void {}

  override onAdd(map: LeafletMap): void {
    super.onAdd(map);
    this.#map = map;
    void this.#load();
  }

  override onRemove(map: LeafletMap): void {
    super.onRemove(map);
    this.#map = undefined;
  }

  /** Shows something else of the same layer. */
  set(asked: Partial<WMTSOptions>): void {
    this.#asked = { ...this.#asked, ...asked };
    void this.#load();
  }

  /** Shows what the server has, once it is known. */
  async #load(): Promise<void> {
    if (this.#isLoading || !this.#map) {
      return;
    }
    this.#isLoading = true;
    try {
      this.#description ??= loadCapabilities(
        capabilitiesUrl(this.#url, this.#asked.params),
        requestOptions(this),
      );
      const capabilities = await this.#description;
      const map = this.#map;
      if (map) {
        this.#show(map, chooseTiles(capabilities, crsOf(map), this.#asked));
      }
    } catch (error) {
      if (this.#map) {
        this.#show(this.#map, undefined);
        reportError(this, error);
      }
    } finally {
      this.#isLoading = false;
    }
  }

  #show(map: LeafletMap, tiles: WMTSTiles | undefined): void {
    const before = this.#tiles;
    this.#tiles = tiles;
    if (before && tiles) {
      // Another style or time has the same grid. The old tiles stay until there are new ones.
      this.redraw();
      return;
    }
    Util.setOptions(this, tiles ? this.#optionsFor(map, tiles) : { minZoom: Infinity });
    // As after a reset of the map, but only for this layer.
    const { viewreset } = this.getEvents();
    if (viewreset) {
      Reflect.apply(viewreset, this, []);
    }
  }

  #optionsFor(map: LeafletMap, { fitting, bounds }: WMTSTiles): Partial<TileLayerOptions> {
    const { detectRetina, minZoom = 0, maxZoom = Infinity, maxNativeZoom = Infinity } = this.#given;
    this.#zoomOffset = detectRetina && devicePixelRatio >= 1.5 ? 1 : 0;
    const hasBounds = !this.#given.bounds && crsOf(map).wrapLng !== undefined;
    return {
      tileSize: fitting.tileSize.divideBy(2 ** this.#zoomOffset).floor(),
      // Tiles for what is further away would be many, so there are none.
      minZoom: Math.max(minZoom, fitting.minZoom - this.#zoomOffset),
      maxZoom,
      maxNativeZoom: Math.min(maxNativeZoom, fitting.maxZoom - this.#zoomOffset),
      // On other maps, a box in degrees has another shape than the area.
      ...(hasBounds && bounds && { bounds }),
    };
  }

  // The tiles ----------------------------------------------------------------

  /** The tile of the server for one of the map, if the layer has it. */
  #tileOf({ x, y, z }: Coords): LevelTile | undefined {
    const found = this.#tiles?.fitting.tileOf({ x, y, z: z + this.#zoomOffset });
    return found && { level: found.level.id, column: found.column, row: found.row };
  }

  #urlOf(coords: Coords): string | undefined {
    const tile = this.#tileOf(coords);
    return this.#tiles && tile && getTileUrl(this.#tiles.source, tile);
  }

  override getTileUrl(coords: Coords): string {
    return this.#urlOf(coords) ?? "";
  }

  override createTile(coords: Coords, done: DoneCallback): HTMLElement {
    if (this.#urlOf(coords) !== undefined) {
      return super.createTile(coords, done);
    }
    return emptyTile(done);
  }

  // What is where --------------------------------------------------------------

  /**
   * Asks a server what is at a place.
   *
   * @returns The features, or `undefined` when the layer shows nothing there or no server can say it.
   */
  askFeatures(
    latLng: LatLngExpression,
    options: WMTSInfoOptions,
    signal: AbortSignal | undefined,
  ): Promise<readonly LayerFeature[]> | undefined {
    const map = this.#map;
    const place = map && tileAt(this, map, latLng);
    const tile = place && this.#tileOf(place.coords);
    if (!map || !this.#tiles || !tile || this.#urlOf(place.coords) === undefined) {
      return undefined;
    }
    const init = requestOptions(this, signal);
    const layer = this.#asked.layer;
    if (options.wmsUrl !== undefined) {
      const { infoFormat = "application/json", queryLayers = layer, featureCount } = options;
      const url = wmsInfoUrl(options.wmsUrl, {
        map,
        place,
        size: this.getTileSize(),
        queryLayers,
        infoFormat,
        featureCount,
      });
      const layers = queryLayers.split(",");
      return loadFeatures(url, { server: "WMS", infoFormat, layers, reader: options, init });
    }
    const { source, infoFormats, fitting } = this.#tiles;
    const infoFormat = infoFormatOf(infoFormats, options);
    const url =
      infoFormat &&
      getFeatureInfoUrl(source, {
        tile,
        // Pixels of the server, which are others than those of the page on a screen with many.
        i: pixelAt(place.at.x, fitting.tileSize.x),
        j: pixelAt(place.at.y, fitting.tileSize.y),
        infoFormat,
      });
    return url
      ? loadFeatures(url, { server: "WMTS", infoFormat, layers: [layer], reader: options, init })
      : undefined;
  }
}
