import {
  defineOptions,
  keepObject,
  parseBoolean,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import type { LatLngExpression } from "leaflet";
import { ArcGISMapLayer, type ArcGISMapLayerOptions } from "../internal/arcgis/map-layer.js";
import type { LayerFeature } from "@mapez/client-core";
import type { FeaturesAtOptions } from "../internal/feature-info.js";
import { ArcGISServiceLayerElement } from "./arcgis-service-layer-element.js";

/**
 * `<leaflet-arcgis-map-layer>`: a map service of ArcGIS, whose address ends in
 * `/MapServer`. Needs a `url`.
 *
 * It shows the tiles of the service if they fit to the map, or else one image
 * of all that the map shows, so that no label is cut off at the edge of a tile.
 *
 * With a listener for `click` or `contextmenu`, the element asks the service
 * what is there. The `hit` of the event is a list of {@link LayerFeature}, the
 * topmost first. When there are none, the event goes on to the layers below.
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
export class ArcGISMapLayerElement<Hit = readonly LayerFeature[]> extends ArcGISServiceLayerElement<
  ArcGISMapLayer,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-arcgis-map-layer";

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
   * Attribute `transparent`: whether images let through what is below.
   *
   * @defaultValue `true`
   */
  declare transparent: boolean | undefined;

  static {
    defineOptions<ArcGISMapLayerElement, ArcGISMapLayer>(this, {
      layers: {
        parse: parseString,
        onlyChanges: true,
        update: (layer, layers) => layer.set({ layers }),
      },
      queryLayers: { parse: parseString, option: false, update: keepObject },
      tolerance: { parse: parseNumber, option: false, update: keepObject },
      transparent: {
        parse: parseBoolean,
        onlyChanges: true,
        update: (layer, transparent) => layer.set({ transparent }),
      },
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
}
