import type { LatLngExpression } from "leaflet";
import { bandsOf, type Parameters, type ServiceInfo } from "./service.js";
import { ServiceLayer, type ServiceLayerOptions } from "./service-layer.js";

/** What an image service has at a place. */
export interface PixelValue {
  /** The value of the first band, such as a height. `NaN` when only other bands have one. */
  readonly value: number;
  /** The value of each band. `NaN` for a band that has none there. */
  readonly values: readonly number[];
  /** The answer of the server. */
  readonly source: Readonly<Record<string, unknown>>;
}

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

/** The parameter for a raster function, which is a name or has its own arguments. */
const ruleOf = (rasterFunction: string | undefined): Parameters =>
  rasterFunction
    ? {
        renderingRule: rasterFunction.trim().startsWith("{")
          ? rasterFunction.trim()
          : JSON.stringify({ rasterFunction }),
      }
    : {};

/** An image service of ArcGIS, which has a value for each pixel. */
export class ArcGISImageLayer extends ServiceLayer<ArcGISImageLayerOptions> {
  static override defaultOptions = {
    // JPG where the image covers all, since that is much smaller, and PNG where something is clear.
    format: "jpgpng",
    opacity: 1,
    // That of tiles.
    zIndex: 1,
  };

  protected override readonly imagePath = "/exportImage";
  /** The numbers in the option `bands`. */
  #bands: readonly number[] = [];

  protected override prepare(info: ServiceInfo): "image" | "tiles" {
    const { rasterFunction, bands, params } = this.options;
    this.#bands = bandsOf(info, bands ?? "");
    return (rasterFunction ?? bands ?? params) === undefined ? "tiles" : "image";
  }

  protected override imageParameters(): Parameters {
    return {
      ...ruleOf(this.options.rasterFunction),
      ...(this.#bands.length > 0 && { bandIds: this.#bands.join(",") }),
    };
  }

  /**
   * Asks the server for the value of a pixel.
   *
   * @returns The value, which is `undefined` for `NoData`. Or `undefined` at once when nothing is
   *   shown there or the service cannot say.
   */
  askPixel(
    latLng: LatLngExpression,
    { queryRasterFunction }: PixelOptions,
    signal: AbortSignal | undefined,
  ): Promise<PixelValue | undefined> | undefined {
    const place = this.shownAt(latLng);
    if (!place?.info.capabilities.includes("Image")) {
      return undefined;
    }
    const { point, resolution } = place;
    const spatialReference = { wkid: place.wkid };
    const parameters = {
      geometry: JSON.stringify({ x: point.x, y: point.y, spatialReference }),
      geometryType: "esriGeometryPoint",
      // Without the size, the server looks in its finest data, which takes long and is not what is
      // shown.
      pixelSize: JSON.stringify({ x: resolution, y: resolution, spatialReference }),
      ...ruleOf(queryRasterFunction),
      returnGeometry: false,
      returnCatalogItems: false,
    };
    return this.ask("/identify", parameters, signal).then(pixelOf);
  }
}

/** Reads the value of an answer, such as `12, 34` for two bands. It can also be `NoData`. */
function pixelOf(source: Readonly<Record<string, unknown>>): PixelValue | undefined {
  const values = String(source["value"])
    .split(/[\s,]+/)
    .map((text) => (text === "" ? Number.NaN : Number(text)));
  const [value = Number.NaN] = values;
  return values.every(Number.isNaN) ? undefined : { value, values, source };
}
