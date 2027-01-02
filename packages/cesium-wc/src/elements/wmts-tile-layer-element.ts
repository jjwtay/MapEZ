import { DEGREES, type LayerFeature, WEB_MERCATOR } from "@mapez/client-core";
import { defineOptions, keepObject, parseRecord, parseString } from "@mapez/element-core";
import { askWMS } from "@mapez/wms-client";
import { askWMTS, chooseTiles, loadCapabilities, type WMTSTiles } from "@mapez/wmts-client";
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

/**
 * `<cesium-wmts-tile-layer>`: the tiles of a Web Map Tile Service on the
 * globe. Needs a `url` and a `layer`.
 *
 * The element first loads the description of the server, its capabilities,
 * which says where the tiles are and at which zooms. Layers of the same server
 * share it. The server has to allow requests from other origins for it. The
 * tiles have to be in web mercator or in degrees, with the usual zooms.
 *
 * With a listener for `click` or `contextmenu`, the element asks the server
 * what is there, if that can answer, or else the WMS of `wms-url`. The `hit` of
 * the event is a list of `LayerFeature`. When there are none, the event goes on
 * to the layers below.
 *
 * `opacity` and what is asked for a click update the existing layer. Other
 * options replace it. `tile-size`, `subdomains` and `tms` do nothing here,
 * since the description has all of that.
 *
 * Errors, such as of a layer that the server does not have, are in the console,
 * or go to the `errorEvent` of the element's layer if that has a listener.
 *
 * It is not registered with the other elements, since what reads the
 * description would make each app larger: import `@mapez/cesium-wc/define-wmts`.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <cesium-wmts-tile-layer
 *   url="https://wmts.example/1.0.0/WMTSCapabilities.xml"
 *   layer="roads"
 *   dimensions='{"Time": "2026-01-01"}'
 * ></cesium-wmts-tile-layer>
 * ```
 */
export class WMTSTileLayerElement<
  Hit = readonly LayerFeature[],
> extends ServerTileLayerElement<Hit> {
  /** The element's tag name. */
  static override readonly elementName: string = "cesium-wmts-tile-layer";

  /**
   * Attribute `url`: the address of the server, such as
   * `https://wmts.example/service`, or that of its description, which often
   * ends in `WMTSCapabilities.xml`. It can also be that of a copy on your own
   * server.
   */
  declare url: string | undefined;
  /** Attribute `layer`: the name of the layer. */
  declare layer: string | undefined;
  /** Attribute `layer-style`: the name of its style. By default, it is the one that the server says. */
  declare layerStyle: string | undefined;
  /** Attribute `format`, such as `image/png`. By default, it is the first one of images. */
  declare format: string | undefined;
  /**
   * Attribute `matrix-set`: the name of the grid of the tiles. By default, it
   * is the one with the most zooms of those that CesiumJS can show.
   */
  declare matrixSet: string | undefined;
  /**
   * Attribute `dimensions`: the values of the layer's dimensions, as a JSON
   * object, such as `{"Time": "2026-01-01"}`. By default, they are those that
   * the server says.
   */
  declare dimensions: Readonly<Record<string, string | number | boolean>> | undefined;
  /**
   * Attribute `info-format`: the format to ask for when the layer is clicked.
   * By default, it is JSON if the server has it. With a `readInfo` it is else
   * GML, or the first one.
   */
  declare infoFormat: string | undefined;
  /**
   * Attribute `wms-url`: the address of a WMS that is asked when the layer is
   * clicked, for a server that has the images and cannot answer.
   */
  declare wmsUrl: string | undefined;
  /**
   * Attribute `query-layers`: comma-separated names of the layers of the WMS to
   * ask. The default is the name of `layer`.
   */
  declare queryLayers: string | undefined;
  /**
   * Attribute `feature-count`: how many features the WMS gives at most.
   *
   * @defaultValue `10`
   */
  declare featureCount: number | undefined;

  static {
    defineOptions<WMTSTileLayerElement, ImageryLayer>(this, {
      layer: { parse: parseString, option: false },
      layerStyle: { parse: parseString, option: false },
      format: { parse: parseString, option: false },
      matrixSet: { parse: parseString, option: false },
      dimensions: { parse: parseRecord, option: false },
      wmsUrl: { parse: parseString, option: false, update: keepObject },
    });
  }

  /** Has a reference to the description, so that it stays for the next layer of this element. */
  #description: ReturnType<typeof loadCapabilities> | undefined;

  /**
   * Creates the layer from the element's options. It has no images until the
   * server has described itself.
   *
   * @returns The layer, or `undefined` without a `url` or a `layer`.
   */
  protected override createLayer(): ImageryLayer | undefined {
    const { url, layer, opacity = 1 } = this;
    return url && layer
      ? stretchOnlyWorlds(
          ImageryLayer.fromProviderAsync(this.#load(url, layer), { alpha: opacity }),
        )
      : undefined;
  }

  async #load(url: string, layer: string): Promise<ServerImageryProvider> {
    const { layerStyle: style, format, matrixSet, dimensions, params } = this;
    this.#description = loadCapabilities(url, { params, init: requestInit(url) });
    const asked = { layer, style, format, matrixSet, dimensions, params };
    const capabilities = await this.#description;
    return this.#show(url, chooseTiles(capabilities, [DEGREES, WEB_MERCATOR], asked));
  }

  #show(url: string, tiles: WMTSTiles): ServerImageryProvider {
    const [tileSize, height] = tiles.tileSize;
    // How many levels CesiumJS has such tiles before the map, whose tiles have 256 pixels.
    const before = Math.log2(tileSize / 256);
    if (tileSize !== height || !Number.isInteger(before)) {
      throw new Error(
        `CesiumJS cannot show the tiles of "${tiles.layer}", which have ${tileSize} x ${height} pixels`,
      );
    }
    const { minZoom = 0, maxZoom = Infinity, attribution } = this;
    const crs: GlobeCrs = tiles.map === WEB_MERCATOR ? "EPSG:3857" : "EPSG:4326";
    const ofMap = ({ x, y, level }: GlobeTile) => ({ x, y, z: level + before });
    return new ServerImageryProvider({
      url,
      crs,
      tileSize,
      maxLevel: Math.max(0, Math.min(maxZoom, tiles.maxZoom) - before),
      bounds: this.bounds ?? boundsOf(tiles),
      attribution,
      urlOf(tile) {
        const wanted = ofMap(tile);
        return wanted.z < minZoom ? undefined : tiles.urlOf(wanted);
      },
      ask: (tile, at, { signal, ...question }) => {
        const { wmsUrl } = this;
        return wmsUrl === undefined
          ? askWMTS(tiles, ofMap(tile), at, { ...question, init: requestInit(url, signal) })
          : askWMS(
              wmsUrl,
              { crs, box: boxOf(crs, tile), width: tileSize, height, at },
              {
                ...question,
                layers: question.queryLayers ?? [tiles.layer],
                init: requestInit(wmsUrl, signal),
              },
            );
      },
    });
  }
}

/** Where the layer is, if the server says it. */
function boundsOf({ bounds }: WMTSTiles): WMTSTileLayerElement["bounds"] {
  const [west, south, east, north] = bounds ?? [];
  return west === undefined || south === undefined || east === undefined || north === undefined
    ? undefined
    : [
        [south, west],
        [north, east],
      ];
}
