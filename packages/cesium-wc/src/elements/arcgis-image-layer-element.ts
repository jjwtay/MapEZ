import { ArcGISImage, type ArcGISService, type PixelValue } from "@mapez/arcgis-client";
import { defineOptions, keepObject, namesIn, parseString } from "@mapez/element-core";
import type { LatLngAlt } from "@mapez/mapi";
import type { ImageryLayer } from "cesium";
import { ArcGISServiceLayerElement } from "./arcgis-service-layer-element.js";
import type { FeaturesAtOptions } from "./server-tile-layer-element.js";

/**
 * `<cesium-arcgis-image-layer>`: an image service of ArcGIS on the globe, such
 * as for heights or satellite images, whose address ends in `/ImageServer`.
 * Needs a `url`.
 *
 * With a listener for `click` or `contextmenu`, the element asks the service
 * for the pixel there. The `hit` of the event is its {@link PixelValue}. Where
 * the service has no data, the event goes on to the layers below.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```html
 * <cesium-arcgis-image-layer
 *   url="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
 *   raster-function="Hillshade Elevation Tinted"
 * ></cesium-arcgis-image-layer>
 * ```
 */
export class ArcGISImageLayerElement<Hit = PixelValue> extends ArcGISServiceLayerElement<
  ArcGISImage,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "cesium-arcgis-image-layer";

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
    defineOptions<ArcGISImageLayerElement, ImageryLayer>(this, {
      rasterFunction: { parse: parseString, option: false },
      queryRasterFunction: { parse: parseString, option: false, update: keepObject },
      bands: { parse: parseString, option: false },
    });
  }

  /**
   * Asks the server for the pixel at a place, as a click does.
   *
   * @param latlng - The place, such as that of an event.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The value, or `undefined` where the service has no data, where the layer shows nothing, or when the service cannot be asked.
   * @throws When the server has an error. The promise is rejected.
   *
   * @example
   * ```ts
   * const height = (await layer.valueAt({ lat: 39.74, lng: -105.5 }))?.value;
   * ```
   */
  async valueAt(
    latlng: LatLngAlt,
    { signal }: FeaturesAtOptions = {},
  ): Promise<PixelValue | undefined> {
    return this.askServer(latlng, signal);
  }

  /**
   * Asks the server for a click.
   *
   * @param latlng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns The value, or `undefined` when there is none or the layer shows nothing there.
   */
  protected override askServer(
    latlng: LatLngAlt,
    signal?: AbortSignal,
  ): Promise<PixelValue | undefined> | undefined {
    const shown = this.shownAt(latlng);
    const rasterFunction = this.queryRasterFunction;
    const asking = shown?.drawing.valueAt(shown.place, { rasterFunction, signal });
    return asking && this.answered(asking, undefined);
  }

  /**
   * What to show of the service, as the options say.
   *
   * @param service - What the service has.
   * @returns What to show.
   */
  protected override drawingOf(service: ArcGISService): ArcGISImage {
    const { rasterFunction, bands, format, params } = this;
    return new ArcGISImage(service, { rasterFunction, bands: namesIn(bands), format, params });
  }
}
