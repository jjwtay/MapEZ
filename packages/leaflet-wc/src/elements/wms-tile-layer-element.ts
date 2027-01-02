import {
  defineOptions,
  keepObject,
  parseBoolean,
  parseNumber,
  parseRecord,
  parseString,
} from "@mapez/element-core";
import {
  type LatLngExpression,
  WMSTileLayer,
  type WMSParams,
  type WMSTileLayerOptions,
} from "leaflet";
import type { LayerFeature, ReadInfo } from "@mapez/client-core";
import { askWms, type FeaturesAtOptions } from "../internal/feature-info.js";
import { parseCrs } from "../internal/parsers.js";
import { TileLayerElement } from "./tile-layer-element.js";

/** The keys each layer last received from the `params` option, to clear them when it changes. */
const extraParamKeys = new WeakMap<WMSTileLayer, readonly string[]>();

/** Changes parameters of a layer if they are other ones, since it then loads all of its tiles again. */
function change(layer: WMSTileLayer, params: Readonly<Record<string, unknown>>): void {
  if (Object.entries(params).some(([name, value]) => layer.wmsParams[name] !== value)) {
    layer.setParams(params);
  }
}

/** Replaces a layer's extra WMS parameters, clearing keys no longer given. */
function setExtraParams(layer: WMSTileLayer, params: Readonly<Record<string, unknown>>): void {
  const cleared = Object.fromEntries(
    (extraParamKeys.get(layer) ?? [])
      .filter((key) => !(key in params))
      .map((key) => [key, undefined]),
  );
  extraParamKeys.set(layer, Object.keys(params));
  change(layer, { ...cleared, ...params });
}

/**
 * `<leaflet-wms-tile-layer>`: a Leaflet `WMSTileLayer`, for tiles from a Web
 * Map Service. Needs a `url`.
 *
 * The WMS parameters (`layers`, `styles`, `format`, `transparent`,
 * `version`, `service`, `request`) update the existing layer with
 * `setParams`. Other parameters, such as `TIME`, go in `params` as a JSON
 * object, which also updates in place. `crs` and `uppercase` replace the
 * layer.
 *
 * With a listener for `click` or `contextmenu`, the element asks the server
 * what is there, with GetFeatureInfo. The `hit` of the event is a list of
 * {@link LayerFeature}. When there are none, the event goes on to the layers
 * below. The server has to allow requests from other origins.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <leaflet-wms-tile-layer
 *   url="https://ows.example/wms"
 *   layers="roads,rivers"
 *   format="image/png"
 *   transparent
 *   params='{"TIME": "2024-01-01"}'
 * ></leaflet-wms-tile-layer>
 * ```
 */
export class WMSTileLayerElement<Hit = readonly LayerFeature[]> extends TileLayerElement<Hit> {
  /** The element's tag name. */
  static override readonly elementName: string = "leaflet-wms-tile-layer";

  /** Attribute `service`. */
  declare service: WMSTileLayerOptions["service"];
  /** Attribute `request`. */
  declare request: WMSTileLayerOptions["request"];
  /** Attribute `layers`: comma-separated WMS layer names. */
  declare layers: WMSTileLayerOptions["layers"];
  /** Attribute `styles`: comma-separated WMS style names. */
  declare styles: WMSTileLayerOptions["styles"];
  /** Attribute `format`, such as `image/png`. */
  declare format: WMSTileLayerOptions["format"];
  /** Attribute `transparent`. */
  declare transparent: WMSTileLayerOptions["transparent"];
  /** Attribute `version`, such as `1.3.0`. */
  declare version: WMSTileLayerOptions["version"];
  /** Attribute `crs`: `EPSG3857`, `EPSG4326`, `EPSG3395` or `Simple`. Defaults to the map's. */
  declare crs: WMSTileLayerOptions["crs"];
  /** Attribute `uppercase`: whether to uppercase parameter names. */
  declare uppercase: WMSTileLayerOptions["uppercase"];
  /** Attribute `params`: other WMS parameters, as a JSON object. */
  declare params: Readonly<Record<string, string | number | boolean>> | undefined;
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
  /**
   * Attribute `feature-count`: how many features the server gives at most.
   *
   * @defaultValue `10`
   */
  declare featureCount: number | undefined;

  static {
    defineOptions<WMSTileLayerElement, WMSTileLayer>(this, {
      service: { parse: parseString, update: (layer, service) => change(layer, { service }) },
      request: { parse: parseString, update: (layer, request) => change(layer, { request }) },
      layers: { parse: parseString, update: (layer, layers) => change(layer, { layers }) },
      styles: { parse: parseString, update: (layer, styles) => change(layer, { styles }) },
      format: { parse: parseString, update: (layer, format) => change(layer, { format }) },
      transparent: {
        parse: parseBoolean,
        update: (layer, transparent) => change(layer, { transparent }),
      },
      version: { parse: parseString, update: (layer, version) => change(layer, { version }) },
      crs: { parse: parseCrs },
      uppercase: { parse: parseBoolean },
      params: { parse: parseRecord, option: false, update: setExtraParams },
      infoFormat: { parse: parseString, option: false, update: keepObject },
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

  /** The WMS tile layer, while the element is in a map and has a `url`. */
  override get leaflet(): WMSTileLayer | undefined {
    const layer = super.leaflet;
    return layer instanceof WMSTileLayer ? layer : undefined;
  }

  /**
   * Asks the server what is at a place, as a click does.
   *
   * @param latLng - The place.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The features, or none where the layer shows nothing.
   *
   * @throws When the server cannot be asked, or its answer cannot be read. The promise is rejected.
   *
   * @example
   * ```ts
   * class RoadLayer extends WMSTileLayerElement {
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
   * @returns The features, or `undefined` when the layer shows nothing there.
   */
  protected override askServer(
    latLng: LatLngExpression,
    signal?: AbortSignal,
  ): Promise<readonly LayerFeature[]> | undefined {
    const { leaflet, targetMap } = this;
    return leaflet && targetMap && askWms(leaflet, targetMap, latLng, this, signal);
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The WMS tile layer, or `undefined` without a `url`, or without a value for a placeholder.
   */
  protected override createLayer(): WMSTileLayer | undefined {
    const { url, params } = this;
    if (url === undefined) {
      return undefined;
    }
    const layer = new WMSTileLayer(url, this.layerOptions<WMSTileLayerOptions>());
    if (!this.updateUrl(layer)) {
      return undefined;
    }
    if (params) {
      extraParamKeys.set(layer, Object.keys(params));
      const extra: Partial<WMSParams> = params;
      layer.setParams(extra, true);
    }
    return this.withReadableImages(layer);
  }
}
