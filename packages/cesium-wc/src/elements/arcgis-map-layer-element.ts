import { ArcGISMap, type ArcGISService } from "@mapez/arcgis-client";
import type { LayerFeature } from "@mapez/client-core";
import {
  defineOptions,
  keepObject,
  namesIn,
  parseBoolean,
  parseNumber,
  parseString,
} from "@mapez/element-core";
import type { LatLngAlt } from "@mapez/mapi";
import type { ImageryLayer } from "cesium";
import { ArcGISServiceLayerElement } from "./arcgis-service-layer-element.js";
import type { FeaturesAtOptions } from "./server-tile-layer-element.js";

/**
 * `<cesium-arcgis-map-layer>`: a map service of ArcGIS on the globe, whose
 * address ends in `/MapServer`. Needs a `url`.
 *
 * With a listener for `click` or `contextmenu`, the element asks the service
 * what is there. The `hit` of the event is a list of {@link LayerFeature}.
 * When there are none, the event goes on to the layers below.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <cesium-arcgis-map-layer
 *   url="https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer"
 *   layers="WatchesWarnings"
 *   opacity="0.7"
 * ></cesium-arcgis-map-layer>
 * ```
 */
export class ArcGISMapLayerElement<Hit = readonly LayerFeature[]> extends ArcGISServiceLayerElement<
  ArcGISMap,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "cesium-arcgis-map-layer";

  /**
   * Attribute `layers`: the layers of the service to show, by id or name,
   * separated by commas. A group shows all that is in it. By default, the
   * service decides. With it, the element always asks for images, since
   * ready-made tiles have all layers in them.
   */
  declare layers: string | undefined;
  /**
   * Attribute `query-layers`: which layers to ask for a click: those that are
   * `visible`, only the `top` one of them that has something there, or a list
   * of ids or names, which are asked also when they are hidden.
   *
   * @defaultValue `"visible"`
   */
  declare queryLayers: string | undefined;
  /**
   * Attribute `tolerance`: how close a click has to be to a feature, in
   * pixels of the image.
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
    defineOptions<ArcGISMapLayerElement, ImageryLayer>(this, {
      layers: { parse: parseString, option: false },
      queryLayers: { parse: parseString, option: false, update: keepObject },
      tolerance: { parse: parseNumber, option: false, update: keepObject },
      transparent: { parse: parseBoolean, option: false },
    });
  }

  /**
   * Asks the server what is at a place, as a click does.
   *
   * @param latlng - The place, such as that of an event.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The features, or none where the layer shows nothing or the service cannot be asked.
   * @throws When the server has an error. The promise is rejected.
   *
   * @example
   * ```ts
   * const features = await layer.featuresAt({ lat: 39, lng: -98 });
   * ```
   */
  async featuresAt(
    latlng: LatLngAlt,
    { signal }: FeaturesAtOptions = {},
  ): Promise<readonly LayerFeature[]> {
    return this.askServer(latlng, signal) ?? [];
  }

  /**
   * Asks the server for a click.
   *
   * @param latlng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns The features, or `undefined` when the layer shows nothing there.
   */
  protected override askServer(
    latlng: LatLngAlt,
    signal?: AbortSignal,
  ): Promise<readonly LayerFeature[]> | undefined {
    const { queryLayers, tolerance } = this;
    const shown = this.shownAt(latlng);
    const isWord = queryLayers === "visible" || queryLayers === "top";
    const asking = shown?.drawing.featuresAt(shown.place, {
      queryLayers: isWord ? queryLayers : namesIn(queryLayers),
      tolerance,
      signal,
    });
    return asking && this.answered(asking, []);
  }

  /**
   * What to show of the service, as the options say.
   *
   * @param service - What the service has.
   * @returns What to show.
   */
  protected override drawingOf(service: ArcGISService): ArcGISMap {
    const { layers, format, transparent, params } = this;
    return new ArcGISMap(service, { layers: namesIn(layers), format, transparent, params });
  }
}
