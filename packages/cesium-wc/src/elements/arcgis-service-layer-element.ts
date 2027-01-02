import {
  type ArcGISDrawing,
  type ArcGISService,
  type LoginNeeded,
  type LoginReason,
  RefusedError,
  serverOf,
} from "@mapez/arcgis-client";
import type { FittingTiles, MapPoint } from "@mapez/client-core";
import {
  defineOptions,
  parseEnum,
  parseNumber,
  parseRecord,
  parseString,
} from "@mapez/element-core";
import type { LatLngAlt } from "@mapez/mapi";
import type { ImageryLayer } from "cesium";
import { ArcGISImageryProvider } from "../internal/arcgis-imagery-provider.js";
import { DescribedService } from "../internal/described-service.js";
import { laterLayer, reportError } from "../internal/later-layer.js";
import { parseBounds, parseCrsOf } from "../internal/parsers.js";
import { type Bounds, boundsOf } from "../internal/rectangle.js";
import {
  boxOf,
  gridOf,
  type GlobeTile,
  levelsBefore,
} from "../internal/server-imagery-provider.js";
import { shownTile } from "../internal/shown-tile.js";
import { ImageryLayerElement } from "./imagery-layer-element.js";

declare global {
  interface GlobalEventHandlersEventMap {
    "cesium-login-needed": CustomEvent<LoginNeeded>;
  }
}

/**
 * What a service of ArcGIS shows at a place of the globe.
 *
 * @typeParam D - What the element shows of a service.
 */
export interface ShownPlace<D extends ArcGISDrawing = ArcGISDrawing> {
  /** What is shown of the service, which can also be asked. */
  readonly drawing: D;
  /** The place in the reference system of the images, with the size of their pixels. */
  readonly place: MapPoint;
}

/** The reference systems that ArcGIS and CesiumJS both have tiles of. */
type ImageCrs = "EPSG:3857" | "EPSG:4326";

/** Ready-made tiles that a globe can show. */
interface ReadyMade {
  readonly crs: ImageCrs;
  readonly tiles: FittingTiles;
  /** How many levels CesiumJS has such tiles before the zooms of `tiles`. */
  readonly before: number;
}

function readyMadeOf(drawing: ArcGISDrawing): ReadyMade | undefined {
  for (const crs of ["EPSG:3857", "EPSG:4326"] as const) {
    const tiles = drawing.tilesFor(gridOf(crs));
    const before = tiles && levelsBefore(tiles.tileSize);
    if (tiles && before !== undefined) {
      return { crs, tiles, before };
    }
  }
  return undefined;
}

/** Text as HTML. */
function htmlOf(text: string): string {
  const element = document.createElement("span");
  element.textContent = text;
  return element.innerHTML;
}

/**
 * The base class of the elements for services of ArcGIS that draw: a map
 * service and an image service.
 *
 * The element first asks the service what it has. Ready-made tiles are shown
 * when they are in web mercator or in degrees. Otherwise, the element asks for
 * an image for each tile of the globe. With `params`, there is always an image,
 * since tiles do not have them.
 *
 * When the server wants a login, the element dispatches the event
 * `cesium-login-needed`, which bubbles to the map and the document. Its
 * `detail` is a {@link LoginNeeded}. It is an error too, unless a listener
 * calls `preventDefault()`. {@link logIn} then loads the layer.
 *
 * Errors are in the console, or go to the `errorEvent` of the element's layer
 * if that has a listener. Those of an image go to the `errorEvent` of its
 * `imageryProvider`.
 *
 * `opacity` and what is asked for a click update the existing layer. Other
 * options replace it. The server has to allow requests from other origins, as
 * ArcGIS does by default.
 *
 * @typeParam D - What the element shows of a service.
 * @typeParam Hit - What is at a place.
 */
export abstract class ArcGISServiceLayerElement<
  D extends ArcGISDrawing = ArcGISDrawing,
  Hit = unknown,
> extends ImageryLayerElement<ImageryLayer, Hit> {
  /** Attribute `url`: the address of the service. */
  declare url: string | undefined;
  /**
   * Attribute `params`: other parameters for images and for clicks, as a JSON
   * object, such as `time`.
   */
  declare params: Readonly<Record<string, string | number | boolean>> | undefined;
  /**
   * Attribute `format`: that of images, such as `jpg`. By default, it is
   * `png32` for a map service and `jpgpng` for an image service.
   */
  declare format: string | undefined;
  /**
   * Attribute `crs`: the reference system of images, `EPSG:4326` or
   * `EPSG:3857`. Only those in degrees go to the poles. Ready-made tiles have
   * their own.
   *
   * @defaultValue `"EPSG:4326"`
   */
  declare crs: "EPSG:3857" | "EPSG:4326" | undefined;
  /**
   * Attribute `tile-size`: how many pixels wide and high an image is. Larger
   * ones cut fewer labels. Ready-made tiles have their own size.
   *
   * @defaultValue `256`
   */
  declare tileSize: number | undefined;
  /**
   * Attribute `min-zoom`: the first zoom that is shown. The layer shows nothing
   * from so far away that the globe would need an earlier one.
   *
   * @defaultValue `0`
   */
  declare minZoom: number | undefined;
  /**
   * Attribute `max-zoom`: the last zoom that is asked for. Nearer to the
   * ground, its images are shown larger.
   *
   * @defaultValue The last one of ready-made tiles, and else without a limit
   */
  declare maxZoom: number | undefined;
  /**
   * Attribute `bounds`: the part of the world that the layer is shown in, as
   * `"south, west, north, east"` in degrees.
   *
   * @defaultValue What the service says for ready-made tiles, and else all of it
   */
  declare bounds: Bounds | undefined;
  /**
   * Attribute `attribution`: where the data is from, as HTML. It is shown on
   * the map.
   *
   * @defaultValue What the service says
   */
  declare attribution: string | undefined;

  static {
    defineOptions<ArcGISServiceLayerElement, ImageryLayer>(this, {
      url: { parse: parseString, option: false },
      params: { parse: parseRecord, option: false },
      format: { parse: parseString, option: false },
      crs: { parse: parseCrsOf(parseEnum<ImageCrs>("EPSG:3857", "EPSG:4326")), option: false },
      tileSize: { parse: parseNumber, option: false },
      minZoom: { parse: parseNumber, option: false },
      maxZoom: { parse: parseNumber, option: false },
      bounds: { parse: parseBounds, option: false },
      attribution: { parse: parseString, option: false },
    });
  }

  /** What the service has, for each layer that this element makes of it. */
  #service: DescribedService | undefined;
  /** What the layer shows, once it is known. */
  #provider: ArcGISImageryProvider<D> | undefined;
  /** Tells when the layer is gone. */
  #gone = new AbortController();
  #refused: LoginReason | undefined;

  /**
   * Why the layer shows nothing, if that is because its server wants a login.
   * As the `detail` of the event `cesium-login-needed`, until there is another
   * login with {@link logIn}.
   */
  get loginNeeded(): LoginNeeded | undefined {
    return this.#refused && this.#loginNeeded(this.#refused);
  }

  #loginNeeded(reason: LoginReason): LoginNeeded {
    return { server: serverOf(this.url ?? ""), reason };
  }

  /** Removes the layer. Called by the browser when the element leaves the document. */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#service?.close();
    this.#service = undefined;
  }

  /**
   * What to show of the service, as the options say.
   *
   * @param service - What the service has.
   * @returns What to show.
   * @throws When the service does not have what is asked for.
   */
  protected abstract drawingOf(service: ArcGISService): D;

  // What is shown ------------------------------------------------------------

  /**
   * Creates the layer from the element's options. It has no images until the
   * service has described itself.
   *
   * @returns The layer, or `undefined` without a `url`.
   */
  protected override createLayer(): ImageryLayer | undefined {
    const { url, opacity = 1 } = this;
    if (this.#service && this.#service.url !== url) {
      this.#service.close();
      this.#service = undefined;
    }
    if (!url) {
      return undefined;
    }
    this.#service ??= new DescribedService(url, () => this.rebuild());
    this.#gone = new AbortController();
    this.#refused = undefined;
    return laterLayer(this.#load(this.#service, this.#gone.signal), { alpha: opacity });
  }

  /**
   * Removes the layer from the globe, and stops its requests.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: ImageryLayer): void {
    this.#gone.abort();
    this.#provider = undefined;
    super.detach(layer);
  }

  async #load(service: DescribedService, signal: AbortSignal): Promise<ArcGISImageryProvider<D>> {
    let drawing: D | undefined;
    try {
      drawing = this.drawingOf(await service.load());
    } catch (error) {
      if (signal.aborted || !(error instanceof RefusedError)) {
        throw error;
      }
      this.#refuse(error);
    }
    const provider = this.#show(service.url, drawing, signal);
    if (!signal.aborted) {
      this.#provider = provider;
    }
    return provider;
  }

  #show(url: string, drawing: D | undefined, signal: AbortSignal): ArcGISImageryProvider<D> {
    const { minZoom = 0, maxZoom = Infinity, attribution } = this;
    const readyMade = drawing && readyMadeOf(drawing);
    const crs = readyMade?.crs ?? this.crs ?? "EPSG:4326";
    const tileSize = readyMade?.tiles.tileSize[0] ?? this.tileSize ?? 256;
    const before = readyMade?.before ?? 0;
    const last = Math.min(maxZoom, readyMade?.tiles.maxZoom ?? Infinity) - before;
    const { copyright = "", bounds } = drawing?.service ?? {};
    const urlOf = (tile: GlobeTile): string | undefined => {
      const zoom = tile.level + before;
      if (!drawing || drawing.shownBy === "nothing" || this.#refused || zoom < minZoom) {
        return undefined;
      }
      if (!readyMade) {
        return drawing.imageUrl({
          crs,
          box: boxOf(crs, tile),
          width: tileSize,
          height: tileSize,
        });
      }
      const wanted = readyMade.tiles.tileOf({ x: tile.x, y: tile.y, z: zoom });
      return wanted && drawing.tileUrl(wanted);
    };
    return new ArcGISImageryProvider<D>(
      {
        url,
        crs,
        tileSize,
        maxLevel: Number.isFinite(last) ? Math.max(0, last) : undefined,
        bounds: this.bounds ?? (readyMade && boundsOf(bounds)),
        attribution: attribution ?? (copyright === "" ? undefined : htmlOf(copyright)),
        urlOf,
      },
      drawing,
      {
        signal,
        onLoad: () => this.requestRender(),
        onRefused: (error) => this.#refuse(error),
      },
    );
  }

  // Logins -------------------------------------------------------------------

  /** Tells that the server wants a login. Says whether somebody takes care of it. */
  #tell(reason: LoginReason): boolean {
    return !this.dispatchEvent(
      new CustomEvent("cesium-login-needed", {
        detail: this.#loginNeeded(reason),
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
  }

  /** Shows nothing new until there is another login, and tells why, once. */
  #refuse(error: RefusedError): void {
    if (this.#refused) {
      return;
    }
    this.#refused = error.reason;
    const layer = this.cesium;
    if (!this.#tell(error.reason) && layer && !layer.isDestroyed()) {
      reportError(layer, error);
    }
  }

  // What is where ------------------------------------------------------------

  /**
   * A place as the globe shows it.
   *
   * @param latlng - The place.
   * @returns What is shown there, or `undefined` where the layer shows nothing.
   */
  protected shownAt(latlng: LatLngAlt): ShownPlace<D> | undefined {
    const provider = this.#provider;
    const { widget } = this;
    const shown = widget && provider && shownTile(widget, provider, latlng);
    return shown && provider.drawing && provider.hasImageOf(shown.tile)
      ? { drawing: provider.drawing, place: shown.place }
      : undefined;
  }

  /**
   * Waits for an answer, or takes another one when the server wants a login and
   * somebody takes care of it.
   *
   * @param asking - The question.
   * @param otherwise - The other answer.
   * @returns The answer.
   */
  protected async answered<T>(asking: Promise<T>, otherwise: T): Promise<T> {
    try {
      return await asking;
    } catch (error) {
      // When the login has ended, the whole layer loads again, and tells it if it cannot.
      if (error instanceof RefusedError && (error.reason === "ended" || this.#tell(error.reason))) {
        return otherwise;
      }
      throw error;
    }
  }
}
