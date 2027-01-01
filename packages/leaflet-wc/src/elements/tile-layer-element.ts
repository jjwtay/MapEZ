import { TileLayer, type TileLayerOptions } from "leaflet";
import { defineOptions } from "../internal/options.js";
import {
  parseBoolean,
  parseBooleanOrString,
  parseEnum,
  parseNumber,
  parseString,
  parseStringOrFalse,
  parseStringOrStrings,
} from "../internal/parsers.js";
import { makeReadable } from "../internal/readable-tiles.js";
import { GridLayerElement } from "./grid-layer-element.js";

const parseReferrerPolicy = parseStringOrFalse(
  parseEnum<ReferrerPolicy>(
    "",
    "no-referrer",
    "no-referrer-when-downgrade",
    "origin",
    "origin-when-cross-origin",
    "same-origin",
    "strict-origin",
    "strict-origin-when-cross-origin",
    "unsafe-url",
  ),
);

/**
 * `<leaflet-tile-layer>`: a Leaflet `TileLayer`, such as OpenStreetMap tiles.
 * Needs a `url` template; until it has one, the element adds no layer.
 *
 * `url` updates the existing layer (`setUrl`), as do `opacity` and `z-index`;
 * other options replace it.
 *
 * @typeParam Hit - What `hitTest` gives.
 *
 * @example
 * ```html
 * <leaflet-tile-layer
 *   url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
 *   max-zoom="19"
 *   attribution="&copy; OpenStreetMap contributors"
 * ></leaflet-tile-layer>
 * ```
 */
export class TileLayerElement<Hit = unknown> extends GridLayerElement<TileLayer, Hit> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-tile-layer";

  /** Attribute `url`: the tile URL template, such as `https://…/{z}/{x}/{y}.png`. */
  declare url: string | undefined;
  /** Attribute `subdomains`: a string of letters, or a JSON array. */
  declare subdomains: TileLayerOptions["subdomains"];
  /** Attribute `error-tile-url`. */
  declare errorTileUrl: TileLayerOptions["errorTileUrl"];
  /** Attribute `zoom-offset`. */
  declare zoomOffset: TileLayerOptions["zoomOffset"];
  /** Attribute `tms`. */
  declare tms: TileLayerOptions["tms"];
  /** Attribute `zoom-reverse`. */
  declare zoomReverse: TileLayerOptions["zoomReverse"];
  /** Attribute `detect-retina`. */
  declare detectRetina: TileLayerOptions["detectRetina"];
  /** Attribute `cross-origin`: a boolean or a CORS setting such as `use-credentials`. */
  declare crossOrigin: TileLayerOptions["crossOrigin"];
  /** Attribute `referrer-policy`: a referrer policy, or `false`. */
  declare referrerPolicy: TileLayerOptions["referrerPolicy"];

  static {
    defineOptions<TileLayerElement, TileLayer>(this, {
      url: { parse: parseString, option: false, update: (layer, url) => layer.setUrl(url) },
      subdomains: { parse: parseStringOrStrings },
      errorTileUrl: { parse: parseString },
      zoomOffset: { parse: parseNumber },
      tms: { parse: parseBoolean },
      zoomReverse: { parse: parseBoolean },
      detectRetina: { parse: parseBoolean },
      crossOrigin: { parse: parseBooleanOrString },
      referrerPolicy: { parse: parseReferrerPolicy },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The tile layer, or `undefined` without a `url`.
   */
  protected override createLayer(): TileLayer | undefined {
    const { url } = this;
    return url === undefined
      ? undefined
      : this.withReadableImages(new TileLayer(url, this.layerOptions<TileLayerOptions>()));
  }

  /**
   * Prepares a new layer for `drawn-within`, which reads the pixels of the
   * images. That needs `cross-origin`, which is tried when the element does not
   * say what to do. If the server does not allow it, the images load without.
   *
   * @param layer - The layer, which is not on a map yet.
   * @returns The same layer.
   */
  protected withReadableImages<L extends TileLayer>(layer: L): L {
    if (this.drawnWithin !== undefined && this.crossOrigin === undefined) {
      makeReadable(layer);
    }
    return layer;
  }
}
