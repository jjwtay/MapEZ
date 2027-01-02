import type { LayerFeature } from "@mapez/client-core";
import {
  defineOptions,
  parseBoolean,
  parseEnum,
  type Parser,
  parseString,
} from "@mapez/element-core";
import { askWMSImage, wmsImageUrl, type WMSVersion } from "@mapez/wms-client";
import { ImageryLayer } from "cesium";
import { requestInit } from "../internal/request-init.js";
import {
  boxOf,
  type GlobeCrs,
  type GlobeTile,
  ServerImageryProvider,
} from "../internal/server-imagery-provider.js";
import { stretchOnlyWorlds } from "../internal/stretch-only-worlds.js";
import { ServerTileLayerElement } from "./server-tile-layer-element.js";

const parseKnownCrs = parseEnum<GlobeCrs>("EPSG:3857", "EPSG:4326", "CRS:84");

/** Leaflet has names without a colon. */
const parseCrs: Parser<GlobeCrs> = (text) => parseKnownCrs(text.replace(/^EPSG(?=\d)/, "EPSG:"));

/** One of several addresses of the same server, which is always the same one for a tile. */
function oneOf(url: string, names: string | readonly string[], { x, y }: GlobeTile): string {
  return url.replaceAll("{s}", names[(x + y) % names.length] ?? "");
}

/**
 * `<cesium-wms-tile-layer>`: the images of a Web Map Service on the globe.
 * Needs a `url` and `layers`.
 *
 * With a listener for `click` or `contextmenu`, the element asks the server
 * what is there, with GetFeatureInfo. The `hit` of the event is a list of
 * `LayerFeature`. When there are none, the event goes on to the layers below.
 * The server has to allow requests from other origins, also for the images.
 *
 * `opacity` and what is asked for a click update the existing layer. Other
 * options replace it. `tms` does nothing here.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <cesium-wms-tile-layer
 *   url="https://ows.example/wms"
 *   layers="roads,rivers"
 *   transparent
 *   params='{"TIME": "2024-01-01"}'
 * ></cesium-wms-tile-layer>
 * ```
 */
export class WMSTileLayerElement<
  Hit = readonly LayerFeature[],
> extends ServerTileLayerElement<Hit> {
  /** The element's tag name. */
  static override readonly elementName: string = "cesium-wms-tile-layer";

  /** Attribute `url`: the address of the server. It can have a `{s}` for one of the `subdomains`. */
  declare url: string | undefined;
  /** Attribute `layers`: comma-separated WMS layer names. */
  declare layers: string | undefined;
  /** Attribute `styles`: comma-separated WMS style names, in the order of the layers. The last ones can be missing. */
  declare styles: string | undefined;
  /**
   * Attribute `format`, such as `image/png`.
   *
   * @defaultValue `"image/png"` with `transparent`, and else `"image/jpeg"`
   */
  declare format: string | undefined;
  /**
   * Attribute `transparent`: whether the layers below are seen where this one has nothing.
   *
   * @defaultValue `false`
   */
  declare transparent: boolean | undefined;
  /**
   * Attribute `version`: `1.0.0`, `1.1.0`, `1.1.1` or `1.3.0`.
   *
   * @defaultValue `"1.1.1"`
   */
  declare version: WMSVersion | undefined;
  /**
   * Attribute `crs`: the reference system of the images, `EPSG:4326`, `CRS:84`
   * or `EPSG:3857`. Only those in degrees go to the poles.
   *
   * @defaultValue `"EPSG:4326"`
   */
  declare crs: GlobeCrs | undefined;
  /**
   * Attribute `info-format`: the format to ask for when the layer is clicked.
   *
   * @defaultValue `"application/json"`
   */
  declare infoFormat: string | undefined;
  /**
   * Attribute `query-layers`: comma-separated names of the layers to ask when
   * the layer is clicked. The default is all of `layers`.
   */
  declare queryLayers: string | undefined;

  static {
    defineOptions<WMSTileLayerElement, ImageryLayer>(this, {
      layers: { parse: parseString, option: false },
      styles: { parse: parseString, option: false },
      format: { parse: parseString, option: false },
      transparent: { parse: parseBoolean, option: false },
      version: {
        parse: parseEnum<WMSVersion>("1.0.0", "1.1.0", "1.1.1", "1.3.0"),
        option: false,
      },
      crs: { parse: parseCrs, option: false },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `url` or `layers`.
   */
  protected override createLayer(): ImageryLayer | undefined {
    const { url, layers, styles, format, transparent, version, params } = this;
    const { crs = "EPSG:4326", tileSize = 256, minZoom = 0, maxZoom, bounds, opacity = 1 } = this;
    const { subdomains = "abc", attribution } = this;
    if (!url || !layers) {
      return undefined;
    }
    const image = {
      layers: layers.split(","),
      styles: styles?.split(","),
      format,
      transparent,
      version,
      params,
    };
    const size = { width: tileSize, height: tileSize };
    const urlOf = (tile: GlobeTile): string | undefined =>
      tile.level < minZoom
        ? undefined
        : wmsImageUrl(oneOf(url, subdomains, tile), { crs, box: boxOf(crs, tile), ...size }, image);
    const provider = new ServerImageryProvider({
      url,
      crs,
      tileSize,
      maxLevel: maxZoom,
      bounds,
      attribution,
      urlOf,
      async ask(tile, at, { signal, ...question }) {
        const address = urlOf(tile) ?? "";
        return askWMSImage(address, at, { ...question, init: requestInit(address, signal) });
      },
    });
    return stretchOnlyWorlds(new ImageryLayer(provider, { alpha: opacity }));
  }
}
