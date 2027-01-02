import {
  defineOptions,
  parseBoolean,
  parseBooleanOrString,
  parseEnum,
  parseNumber,
  parseRecord,
  parseString,
  parseStringOrFalse,
  parseStringOrStrings,
} from "@mapez/element-core";
import { TileLayer, type TileLayerOptions } from "leaflet";
import { makeReadable } from "../internal/readable-tiles.js";
import { fillIn, missingIn } from "../internal/url-values.js";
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
 * Needs a `url` template; until it has one, with a value for each placeholder,
 * the element adds no layer.
 *
 * `url` and `url-values` update the existing layer (`setUrl`), as do `opacity`
 * and `z-index`; other options replace it.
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
  /**
   * Attribute `url-values`: the values for placeholders of your own in `url`, as
   * a JSON object, such as `{"apikey": "…"}` for `{apikey}`. They are put in as
   * they are, without encoding. One that is `undefined` is missing, which is of
   * use while a key is still loading.
   *
   * @example
   * ```html
   * <leaflet-tile-layer
   *   url="https://tiles.example/{z}/{x}/{y}.png?key={apikey}"
   *   url-values='{"apikey": "…"}'
   * ></leaflet-tile-layer>
   * ```
   */
  declare urlValues: Readonly<Record<string, string | number | boolean | undefined>> | undefined;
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
      // These two update the layer too, in `setOption`.
      url: { parse: parseString, option: false },
      urlValues: { parse: parseRecord, option: false },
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

  /** Whether the layer waits to be replaced, since a value for its address was missing. */
  #isOutdated = false;
  /** The name of the value that is missing. */
  #missing: string | undefined;

  /**
   * Sets an option; `url` and `urlValues` update the existing layer, if all
   * placeholders have a value.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to unset it.
   * @internal
   */
  override setOption(property: string, value: unknown): void {
    const layer = this.leaflet;
    if (!layer || (property !== "url" && property !== "urlValues")) {
      super.setOption(property, value);
      return;
    }
    this.storeOption(property, value);
    if (this.#isOutdated || !this.updateUrl(layer)) {
      // The other one of the two can follow in the same task. Until then the layer stays as it is.
      this.#isOutdated = true;
      this.rebuildLater();
    }
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The tile layer, or `undefined` without a `url`, or without a value for a placeholder.
   */
  protected override createLayer(): TileLayer | undefined {
    const { url } = this;
    if (url === undefined) {
      return undefined;
    }
    const layer = new TileLayer(url, this.layerOptions<TileLayerOptions>());
    return this.updateUrl(layer) ? this.withReadableImages(layer) : undefined;
  }

  /**
   * Takes the layer off the map.
   *
   * @param layer - The layer to remove.
   */
  protected override detach(layer: TileLayer): void {
    super.detach(layer);
    this.#isOutdated = false;
  }

  /**
   * Gives a layer the `url` with the `urlValues` in it. Override it for a layer
   * that has values of its own for placeholders.
   *
   * @param layer - The layer.
   * @returns Whether it has the address. If not, a value is missing, or the layer has to be replaced.
   */
  protected updateUrl(layer: TileLayer): boolean {
    const url = this.fullUrl(layer.options);
    if (url !== undefined) {
      layer.setUrl(url);
    }
    return url !== undefined;
  }

  /**
   * The `url` with the `urlValues` in it. Says in the console which value is
   * missing, unless it is `undefined` on purpose.
   *
   * @param options - The options of the layer, which Leaflet takes as values too.
   * @returns The address, or `undefined` without a `url`, or without a value for a placeholder.
   */
  protected fullUrl(options: object = {}): string | undefined {
    const { url, urlValues = {} } = this;
    if (url === undefined) {
      return undefined;
    }
    const full = fillIn(url, urlValues);
    const missing = missingIn(full, options);
    if (missing !== undefined && missing !== this.#missing && !(missing in urlValues)) {
      // The value can still follow in the same task.
      setTimeout(() => {
        if (this.#missing === missing) {
          console.warn(`<${this.localName}>: no value for {${missing}} in url`);
        }
      });
    }
    this.#missing = missing;
    return missing === undefined ? full : undefined;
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
