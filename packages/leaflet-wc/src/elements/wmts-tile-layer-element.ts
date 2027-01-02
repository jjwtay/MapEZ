import {
  defineOptions,
  keepObject,
  parseNumber,
  parseRecord,
  parseString,
} from "@mapez/element-core";
import type { LayerFeature, ReadInfo } from "@mapez/client-core";
import type { LatLngExpression, TileLayerOptions } from "leaflet";
import type { FeaturesAtOptions } from "../internal/feature-info.js";
import { WMTSTileLayer } from "../internal/wmts/tile-layer.js";
import { TileLayerElement } from "./tile-layer-element.js";

declare global {
  interface HTMLElementTagNameMap {
    "leaflet-wmts-tile-layer": WMTSTileLayerElement;
  }
}

/**
 * `<leaflet-wmts-tile-layer>`: the tiles of a Web Map Tile Service. Needs a
 * `url` and a `layer`.
 *
 * The element first loads the description of the server, its capabilities,
 * which says where the tiles are and at which zooms. Layers of the same server
 * share it. The server has to allow requests from other origins for it. The
 * tiles have to be in the reference system of the map, with its zooms.
 *
 * `layer-style`, `format` and `dimensions` update the existing layer. Its old
 * tiles stay until there are new ones. Other options replace it. `tile-size`,
 * `subdomains`, `tms`, `zoom-offset` and `zoom-reverse` do nothing here, since
 * the description has all of that.
 *
 * With a listener for `click` or `contextmenu`, the element asks the server
 * what is there, if that can answer, or else the WMS of `wms-url`. The `hit` of
 * the event is a list of {@link LayerFeature}. When there are none, the event
 * goes on to the layers below.
 *
 * Errors, such as of a layer that the server does not have, are in the console,
 * or go to the event `error` of the element's Leaflet layer if that has a
 * listener.
 *
 * It is not registered with the other elements, since what reads the
 * description would make each app larger: import `@mapez/leaflet-wc/define-wmts`.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <leaflet-wmts-tile-layer
 *   url="https://wmts.example/1.0.0/WMTSCapabilities.xml"
 *   layer="roads"
 *   dimensions='{"Time": "2026-01-01"}'
 * ></leaflet-wmts-tile-layer>
 * ```
 */
export class WMTSTileLayerElement<Hit = readonly LayerFeature[]> extends TileLayerElement<Hit> {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-wmts-tile-layer";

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
   * is the one that fits to the map.
   */
  declare matrixSet: string | undefined;
  /**
   * Attribute `dimensions`: the values of the layer's dimensions, as a JSON
   * object, such as `{"Time": "2026-01-01"}`. By default, they are those that
   * the server says.
   */
  declare dimensions: Readonly<Record<string, string | number | boolean>> | undefined;
  /**
   * Attribute `params`: other parameters of all requests, as a JSON object,
   * such as a key.
   */
  declare params: Readonly<Record<string, string | number | boolean>> | undefined;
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
    defineOptions<WMTSTileLayerElement, WMTSTileLayer>(this, {
      layer: { parse: parseString, option: false },
      layerStyle: {
        parse: parseString,
        option: false,
        onlyChanges: true,
        update: (layer, layerStyle) => layer.set({ style: layerStyle }),
      },
      format: {
        parse: parseString,
        option: false,
        onlyChanges: true,
        update: (layer, format) => layer.set({ format }),
      },
      matrixSet: { parse: parseString, option: false },
      dimensions: {
        parse: parseRecord,
        option: false,
        onlyChanges: true,
        update: (layer, dimensions) => layer.set({ dimensions }),
      },
      params: { parse: parseRecord, option: false },
      infoFormat: { parse: parseString, option: false, update: keepObject },
      wmsUrl: { parse: parseString, option: false, update: keepObject },
      queryLayers: { parse: parseString, option: false, update: keepObject },
      featureCount: { parse: parseNumber, option: false, update: keepObject },
      readInfo: { option: false, update: keepObject },
    });
  }

  /**
   * Reads the answer of the server into features. A property only. Without it,
   * the answer has to be GeoJSON. For GML there is `readGml` of
   * `@mapez/leaflet-wc/gml`.
   *
   * @param text - The answer, which is not empty and not an error.
   * @param type - What the server says that it is, such as `text/html`.
   * @returns The features. An empty list is no hit.
   */
  readInfo?(text: string, type: string): ReturnType<ReadInfo>;

  /**
   * Asks the server what is at a place, as a click does.
   *
   * @param latLng - The place.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The features, or none where the layer shows nothing or no server can answer.
   *
   * @throws When the server cannot be asked, or its answer cannot be read. The promise is rejected.
   *
   * @example
   * ```ts
   * class RoadLayer extends WMTSTileLayerElement {
   *   async hitTest(point, context) {
   *     const features = await this.featuresAt(context.latlng, context);
   *     const roads = features.filter(({ properties }) => properties.kind === "road");
   *     return roads.length > 0 && roads;
   *   }
   * }
   * ```
   */
  async featuresAt(
    latLng: LatLngExpression,
    { signal }: FeaturesAtOptions = {},
  ): Promise<readonly LayerFeature[]> {
    return this.askServer(latLng, signal) ?? [];
  }

  /**
   * Asks the server for a click.
   *
   * @param latLng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns The features, or `undefined` when the layer shows nothing there or no server can answer.
   */
  protected override askServer(
    latLng: LatLngExpression,
    signal?: AbortSignal,
  ): Promise<readonly LayerFeature[]> | undefined {
    const { leaflet } = this;
    return leaflet instanceof WMTSTileLayer ? leaflet.askFeatures(latLng, this, signal) : undefined;
  }

  /** The address that the layer has. */
  #url: string | undefined;

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `url` or a `layer`.
   */
  protected override createLayer(): WMTSTileLayer | undefined {
    const { layer, layerStyle, format, matrixSet, dimensions, params } = this;
    const url = this.fullUrl();
    if (!url || !layer) {
      return undefined;
    }
    const asked = { layer, style: layerStyle, format, matrixSet, dimensions, params };
    this.#url = url;
    return this.withReadableImages(
      new WMTSTileLayer(url, asked, this.layerOptions<TileLayerOptions>()),
    );
  }

  /**
   * Another address is another server, so the layer has to be replaced.
   *
   * @returns Whether the layer has the address already.
   */
  protected override updateUrl(): boolean {
    return this.fullUrl() === this.#url;
  }
}
