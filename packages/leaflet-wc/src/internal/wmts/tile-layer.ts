import type { Box, LayerFeature, MapTile } from "@mapez/client-core";
import { askWMS } from "@mapez/wms-client";
import {
  askWMTS,
  chooseTiles,
  loadCapabilities,
  type WMTSOptions,
  type WMTSTiles,
} from "@mapez/wmts-client";
import {
  Bounds,
  type Coords,
  type DoneCallback,
  LatLngBounds,
  type LatLngExpression,
  type LeafletMap,
  Point,
  TileLayer,
  type TileLayerEventMap,
  type TileLayerOptions,
  Util,
} from "leaflet";
import { type FeatureInfoOptions, questionOf, requestOptions, tileAt } from "../feature-info.js";
import { emptyTile } from "../empty-tile.js";
import { boxAt, crsOf, gridOf } from "../map-grid.js";
import { type ErrorEvents, reportError } from "../report-error.js";

/** What to ask for a click. */
export interface WMTSInfoOptions extends FeatureInfoOptions {
  /** The address of a WMS that answers in place of the WMTS. */
  readonly wmsUrl?: string | undefined;
}

/** A box in degrees, as Leaflet wants it. */
const boundsOf = ([west, south, east, north]: Box): LatLngBounds =>
  new LatLngBounds([south, west], [north, east]);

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
      this.#description ??= loadCapabilities(this.#url, {
        params: this.#asked.params,
        init: requestOptions(this),
      });
      const capabilities = await this.#description;
      const map = this.#map;
      if (map) {
        this.#show(map, chooseTiles(capabilities, gridOf(map), this.#asked));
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

  #optionsFor(map: LeafletMap, tiles: WMTSTiles): Partial<TileLayerOptions> {
    const { detectRetina, minZoom = 0, maxZoom = Infinity, maxNativeZoom = Infinity } = this.#given;
    this.#zoomOffset = detectRetina && devicePixelRatio >= 1.5 ? 1 : 0;
    const hasBounds = !this.#given.bounds && crsOf(map).wrapLng !== undefined;
    return {
      tileSize: new Point(...tiles.tileSize).divideBy(2 ** this.#zoomOffset).floor(),
      // Tiles for what is further away would be many, so there are none.
      minZoom: Math.max(minZoom, tiles.minZoom - this.#zoomOffset),
      maxZoom,
      maxNativeZoom: Math.min(maxNativeZoom, tiles.maxZoom - this.#zoomOffset),
      // On other maps, a box in degrees has another shape than the area.
      ...(hasBounds && tiles.bounds && { bounds: boundsOf(tiles.bounds) }),
    };
  }

  // The tiles ----------------------------------------------------------------

  /** The tile as the grid of the map has it, which can be of another zoom than that of the layer. */
  #tileOf({ x, y, z }: Coords): MapTile {
    return { x, y, z: z + this.#zoomOffset };
  }

  #urlOf(coords: Coords): string | undefined {
    return this.#tiles?.urlOf(this.#tileOf(coords));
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
    const tiles = this.#tiles;
    const place = map && tileAt(this, map, latLng);
    if (!map || !tiles || !place || this.#urlOf(place.coords) === undefined) {
      return undefined;
    }
    const { coords, at } = place;
    const question = questionOf(this, options, signal);
    if (options.wmsUrl === undefined) {
      return askWMTS(tiles, this.#tileOf(coords), at, question);
    }
    const crs = crsOf(map);
    const size = this.getTileSize();
    const northWest = coords.scaleBy(size);
    const box = boxAt(crs, new Bounds(northWest, northWest.add(size)), coords.z);
    return askWMS(
      options.wmsUrl,
      { crs: crs.code ?? "", box, width: size.x, height: size.y, at },
      { ...question, layers: question.queryLayers ?? [tiles.layer] },
    );
  }
}
