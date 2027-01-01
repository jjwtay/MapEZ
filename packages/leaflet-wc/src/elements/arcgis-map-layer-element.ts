import type { LatLngExpression } from "leaflet";
import { ArcGISMapLayer, type ArcGISMapLayerOptions } from "../internal/arcgis/map-layer.js";
import type { FeaturesAtOptions, LayerFeature } from "../internal/feature-info.js";
import { defineOptions, keepLayer } from "../internal/options.js";
import { parseBoolean, parseNumber, parseRecord, parseString } from "../internal/parsers.js";
import { InteractiveLayerElement } from "./interactive-layer-element.js";

/** Gives the layer an option that it can change without being replaced. */
const update =
  <K extends keyof ArcGISMapLayerOptions>(name: K) =>
  (layer: ArcGISMapLayer, value: ArcGISMapLayerOptions[K]): void =>
    layer.update({ [name]: value });

/**
 * `<leaflet-arcgis-map-layer>`: a map service of ArcGIS, whose address ends in
 * `/MapServer`. Needs a `url`.
 *
 * The element first asks the service what it has. Ready-made tiles are shown
 * when they fit to the map. Otherwise, the element asks for one image of all
 * that the map shows each time the map has moved, so that no label is cut off
 * at the edge of a tile. The server has to allow requests from other origins,
 * as ArcGIS does by default.
 *
 * With a listener for `click` or `contextmenu`, the element asks the service
 * what is there. The `hit` of the event is a list of {@link LayerFeature}, the
 * topmost first. When there are none, the event goes on to the layers below.
 *
 * Errors are in the console, or go to the event `error` of the element's
 * Leaflet layer if that has a listener.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <leaflet-arcgis-map-layer
 *   url="https://gis.example/arcgis/rest/services/Roads/MapServer"
 *   layers="0,2"
 * ></leaflet-arcgis-map-layer>
 * ```
 */
export class ArcGISMapLayerElement<Hit = readonly LayerFeature[]> extends InteractiveLayerElement<
  ArcGISMapLayer,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-arcgis-map-layer";

  /** Attribute `url`: the address of the service, which ends in `/MapServer`. */
  declare url: string | undefined;
  /**
   * Attribute `layers`: which layers of the service to show, by id or name,
   * separated by commas. Without it, the service decides. An empty one shows
   * none. Tiles have all layers in them, so with this there is an image.
   */
  declare layers: string | undefined;
  /**
   * Attribute `query-layers`: which layers of the service to ask for a click.
   * It is `visible` for those that are shown, `top` for the topmost of them
   * that has something there, or a list of ids or names, separated by commas.
   * Those in a list are asked also when they are not shown.
   *
   * @defaultValue `"visible"`
   */
  declare queryLayers: string | undefined;
  /**
   * Attribute `tolerance`: how close a click has to be to a feature, in
   * pixels.
   *
   * @defaultValue `3`
   */
  declare tolerance: number | undefined;
  /**
   * Attribute `format`: that of images, such as `jpg`.
   *
   * @defaultValue `"png32"`
   */
  declare format: string | undefined;
  /**
   * Attribute `transparent`: whether images let through what is below.
   *
   * @defaultValue `true`
   */
  declare transparent: boolean | undefined;
  /**
   * Attribute `params`: other parameters for images and clicks, as a JSON
   * object, such as `time` or `layerDefs`. Tiles do not have them, so with
   * this there is an image.
   */
  declare params: Readonly<Record<string, string | number | boolean>> | undefined;
  /** Attribute `opacity`. */
  declare opacity: number | undefined;
  /**
   * Attribute `z-index`: the place among the layers of the same pane.
   *
   * @defaultValue `1`
   */
  declare zIndex: number | undefined;
  /** Attribute `min-zoom`: the lowest zoom that the layer is shown at. */
  declare minZoom: number | undefined;
  /** Attribute `max-zoom`: the highest zoom that the layer is shown at. */
  declare maxZoom: number | undefined;

  static {
    defineOptions<ArcGISMapLayerElement, ArcGISMapLayer>(this, {
      url: { parse: parseString, option: false },
      layers: { parse: parseString, update: update("layers") },
      queryLayers: { parse: parseString, option: false, update: keepLayer },
      tolerance: { parse: parseNumber, option: false, update: keepLayer },
      format: { parse: parseString, update: update("format") },
      transparent: { parse: parseBoolean, update: update("transparent") },
      params: { parse: parseRecord, update: update("params") },
      opacity: { parse: parseNumber, update: update("opacity") },
      zIndex: { parse: parseNumber, update: update("zIndex") },
      minZoom: { parse: parseNumber },
      maxZoom: { parse: parseNumber },
    });
  }

  /**
   * Asks the server what is at a place, as a click does.
   *
   * @param latLng - The place.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The features, or none where the layer shows nothing or the service cannot be asked.
   * @throws When the server has an error. The promise is rejected.
   *
   * @example
   * ```ts
   * const features = await layer.featuresAt([39, -98]);
   * ```
   */
  async featuresAt(
    latLng: LatLngExpression,
    { signal }: FeaturesAtOptions = {},
  ): Promise<readonly LayerFeature[]> {
    return this.askFeatures(latLng, signal) ?? [];
  }

  /**
   * Asks the server for a click.
   *
   * @param latLng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns The features, or `undefined` when the layer shows nothing there.
   */
  protected override askFeatures(
    latLng: LatLngExpression,
    signal?: AbortSignal,
  ): Promise<readonly LayerFeature[]> | undefined {
    return this.leaflet?.askFeatures(latLng, this, signal);
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `url`.
   */
  protected override createLayer(): ArcGISMapLayer | undefined {
    const { url } = this;
    return url ? new ArcGISMapLayer(url, this.layerOptions<ArcGISMapLayerOptions>()) : undefined;
  }

  /**
   * What the layer is drawn on.
   *
   * @param layer - The layer.
   * @returns The element that holds its tiles or its image.
   */
  protected override drawnOn(layer: ArcGISMapLayer): Element {
    return layer.getContainer();
  }
}
