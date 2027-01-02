import { defineOptions, keepObject, parseString } from "@mapez/element-core";
import type { PixelValue } from "@mapez/arcgis-client";
import type { LatLngExpression } from "leaflet";
import { ArcGISImageLayer, type ArcGISImageLayerOptions } from "../internal/arcgis/image-layer.js";
import type { FeaturesAtOptions } from "../internal/feature-info.js";
import { ArcGISServiceLayerElement } from "./arcgis-service-layer-element.js";

/**
 * `<leaflet-arcgis-image-layer>`: an image service of ArcGIS, such as for
 * heights or satellite images, whose address ends in `/ImageServer`. Needs a
 * `url`.
 *
 * With a listener for `click` or `contextmenu`, the element asks the service
 * for the pixel there. The `hit` of the event is its {@link PixelValue}. Where
 * the service has no data, the event goes on to the layers below.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <leaflet-arcgis-image-layer
 *   url="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
 *   raster-function="Hillshade Elevation Tinted"
 * ></leaflet-arcgis-image-layer>
 * ```
 */
export class ArcGISImageLayerElement<Hit = PixelValue> extends ArcGISServiceLayerElement<
  ArcGISImageLayer,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-arcgis-image-layer";

  /**
   * Attribute `raster-function`: how the server makes an image of the data. It
   * is the name of a function that the service or ArcGIS has, such as
   * `Hillshade`, or a whole rule as JSON, with the arguments of the function.
   * Without it, the service decides.
   */
  declare rasterFunction: string | undefined;
  /**
   * Attribute `query-raster-function`: the function for the value of a click,
   * in the same form. Without it, the value is that of the data itself, such
   * as a height, whatever `raster-function` shows.
   */
  declare queryRasterFunction: string | undefined;
  /**
   * Attribute `bands`: which bands are red, green and blue in the image, by
   * name or by number from 0, separated by commas.
   */
  declare bands: string | undefined;

  static {
    defineOptions<ArcGISImageLayerElement, ArcGISImageLayer>(this, {
      rasterFunction: {
        parse: parseString,
        onlyChanges: true,
        update: (layer, rasterFunction) => layer.set({ rasterFunction }),
      },
      queryRasterFunction: { parse: parseString, option: false, update: keepObject },
      bands: {
        parse: parseString,
        onlyChanges: true,
        update: (layer, bands) => layer.set({ bands }),
      },
    });
  }

  /**
   * Asks the server for the pixel at a place, as a click does.
   *
   * @param latLng - The place.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The value, or `undefined` where the service has no data, where the layer shows nothing, or when the service cannot be asked.
   * @throws When the server has an error. The promise is rejected.
   *
   * @example
   * ```ts
   * const height = (await layer.valueAt([39.74, -105.5]))?.value;
   * ```
   */
  async valueAt(
    latLng: LatLngExpression,
    { signal }: FeaturesAtOptions = {},
  ): Promise<PixelValue | undefined> {
    return this.askServer(latLng, signal);
  }

  /**
   * Asks the server for a click.
   *
   * @param latLng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns The value, or `undefined` when there is none or the layer shows nothing there.
   */
  protected override askServer(
    latLng: LatLngExpression,
    signal?: AbortSignal,
  ): Promise<PixelValue | undefined> | undefined {
    return this.leaflet?.askPixel(latLng, this, signal);
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `url`.
   */
  protected override createLayer(): ArcGISImageLayer | undefined {
    const { url } = this;
    return url
      ? new ArcGISImageLayer(url, this.layerOptions<ArcGISImageLayerOptions>())
      : undefined;
  }
}
