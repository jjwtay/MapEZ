import { ArcGISImage, type ArcGISService, type PixelValue } from "@mapez/arcgis-client";
import type { LatLngExpression } from "leaflet";
import { namesIn } from "@mapez/element-core";
import { ServiceLayer, type ServiceLayerOptions } from "./service-layer.js";

export interface ArcGISImageLayerOptions extends ServiceLayerOptions {
  /** The raster function for the image: a name, or a rule as JSON. */
  rasterFunction?: string | undefined;
  /** The bands to show, by number or name, separated by commas. */
  bands?: string | undefined;
}

/** What to ask about a place. */
export interface PixelOptions {
  /** The raster function for the value. */
  readonly queryRasterFunction?: string | undefined;
}

/** An image service of ArcGIS, which has a value for each pixel. */
export class ArcGISImageLayer extends ServiceLayer<ArcGISImage, ArcGISImageLayerOptions> {
  protected override drawingOf(service: ArcGISService): ArcGISImage {
    const { rasterFunction, bands, format, params } = this.options;
    return new ArcGISImage(service, { rasterFunction, bands: namesIn(bands), format, params });
  }

  /**
   * Asks the server for the value of a pixel.
   *
   * @returns The value, which is `undefined` for `NoData`. Or `undefined` at once when nothing is
   *   shown there or the service cannot say.
   */
  askPixel(
    latLng: LatLngExpression,
    { queryRasterFunction: rasterFunction }: PixelOptions,
    signal: AbortSignal | undefined,
  ): Promise<PixelValue | undefined> | undefined {
    const shown = this.shownAt(latLng);
    const asking = shown?.drawing.valueAt(shown.place, { rasterFunction, signal });
    return asking && this.answered(asking, undefined);
  }
}
