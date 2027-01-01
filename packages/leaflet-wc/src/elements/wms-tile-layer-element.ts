import { WMSTileLayer, type WMSParams, type WMSTileLayerOptions } from "leaflet";
import { defineOptions } from "../internal/options.js";
import { parseBoolean, parseCrs, parseRecord, parseString } from "../internal/parsers.js";
import { TileLayerElement } from "./tile-layer-element.js";

/** The keys each layer last received from the `params` option, to clear them when it changes. */
const extraParamKeys = new WeakMap<WMSTileLayer, readonly string[]>();

/** Replaces a layer's extra WMS parameters, clearing keys no longer given. */
function setExtraParams(layer: WMSTileLayer, params: Readonly<Record<string, unknown>>): void {
  const cleared = Object.fromEntries(
    (extraParamKeys.get(layer) ?? [])
      .filter((key) => !(key in params))
      .map((key) => [key, undefined]),
  );
  extraParamKeys.set(layer, Object.keys(params));
  layer.setParams({ ...cleared, ...params });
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
 * @typeParam Hit - What `hitTest` gives.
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
export class WMSTileLayerElement<Hit = unknown> extends TileLayerElement<Hit> {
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

  static {
    defineOptions<WMSTileLayerElement, WMSTileLayer>(this, {
      service: { parse: parseString, update: (layer, service) => layer.setParams({ service }) },
      request: { parse: parseString, update: (layer, request) => layer.setParams({ request }) },
      layers: { parse: parseString, update: (layer, layers) => layer.setParams({ layers }) },
      styles: { parse: parseString, update: (layer, styles) => layer.setParams({ styles }) },
      format: { parse: parseString, update: (layer, format) => layer.setParams({ format }) },
      transparent: {
        parse: parseBoolean,
        update: (layer, transparent) => layer.setParams({ transparent }),
      },
      version: { parse: parseString, update: (layer, version) => layer.setParams({ version }) },
      crs: { parse: parseCrs },
      uppercase: { parse: parseBoolean },
      params: { parse: parseRecord, option: false, update: setExtraParams },
    });
  }

  /** The WMS tile layer, while the element is in a map and has a `url`. */
  override get leaflet(): WMSTileLayer | undefined {
    const layer = super.leaflet;
    return layer instanceof WMSTileLayer ? layer : undefined;
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The WMS tile layer, or `undefined` without a `url`.
   */
  protected override createLayer(): WMSTileLayer | undefined {
    const { url, params } = this;
    if (url === undefined) {
      return undefined;
    }
    const layer = new WMSTileLayer(url, this.layerOptions<WMSTileLayerOptions>());
    if (params) {
      extraParamKeys.set(layer, Object.keys(params));
      const extra: Partial<WMSParams> = params;
      layer.setParams(extra, true);
    }
    return layer;
  }
}
