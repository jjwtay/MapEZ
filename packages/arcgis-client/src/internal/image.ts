import type { MapPoint, RequestParameters } from "@mapez/client-core";
import type { ArcGISImageOptions, ArcGISService, PixelValue, ValueAtOptions } from "../types.js";
import { ArcGISDrawing, wkidOf } from "./drawing.js";

/** The numbers of bands that are given by number or name. */
const bandsOf = (
  names: readonly string[],
  bands: readonly (number | string)[],
): readonly number[] =>
  bands.map((band) => {
    // A raster function can have other bands than the service, so each number may be right.
    const number = /^\d+$/.test(String(band)) ? Number(band) : names.indexOf(String(band));
    if (number === -1) {
      throw new Error(`The ArcGIS service has no band "${band}"`);
    }
    return number;
  });

/** The parameter for a raster function, which is a name or has its own arguments. */
const ruleOf = (rasterFunction: string | undefined): RequestParameters =>
  rasterFunction
    ? {
        renderingRule: rasterFunction.trim().startsWith("{")
          ? rasterFunction.trim()
          : JSON.stringify({ rasterFunction }),
      }
    : {};

/** Reads the value of an answer, such as `12, 34` for two bands. It can also be `NoData`. */
function pixelOf(source: Readonly<Record<string, unknown>>): PixelValue | undefined {
  const values = String(source["value"])
    .split(/[\s,]+/)
    .map((text) => (text === "" ? Number.NaN : Number(text)));
  const [value = Number.NaN] = values;
  return values.every(Number.isNaN) ? undefined : { value, values, source };
}

/**
 * What a map shows of an image service, whose address ends in `/ImageServer`. It has a value for each
 * pixel.
 *
 * @example
 * ```ts
 * import { ArcGISImage, loadService } from "@mapez/arcgis-client";
 *
 * const service = await loadService("https://example.com/arcgis/rest/services/Height/ImageServer");
 * const image = new ArcGISImage(service, { rasterFunction: "Hillshade" });
 * const height = await image.valueAt({ crs: "EPSG:3857", point: [0, 0], resolution: 10 });
 * ```
 */
export class ArcGISImage extends ArcGISDrawing {
  readonly shownBy: "image" | "tiles";
  readonly #options: ArcGISImageOptions;
  readonly #bands: readonly number[];

  /**
   * @param service - The service, of {@link loadService}.
   * @param options - What to show of it.
   * @throws When the service does not have one of the `bands`.
   */
  constructor(service: ArcGISService, options: ArcGISImageOptions = {}) {
    super(service, options);
    const { rasterFunction, bands, params } = options;
    this.#options = options;
    this.#bands = bandsOf(service.bands, bands ?? []);
    this.shownBy = (rasterFunction ?? bands ?? params) === undefined ? "tiles" : "image";
  }

  /** @internal */
  protected override imageOf() {
    // JPG where the image covers all, since that is much smaller, and PNG where something is clear.
    const { format = "jpgpng", rasterFunction } = this.#options;
    return {
      path: "/exportImage",
      parameters: {
        format,
        ...ruleOf(rasterFunction),
        ...(this.#bands.length > 0 && { bandIds: this.#bands.join(",") }),
      },
    };
  }

  /**
   * Asks the server for the value of a pixel, such as a height.
   *
   * @param place - The place as the map shows it.
   * @param options - How to ask for it.
   * @returns The value, which is `undefined` where the image has none. Or `undefined` at once when the
   * service cannot say.
   * @throws When the reference system has no EPSG code. The promise is rejected when the server cannot be
   * asked or has an error, with a {@link RefusedError} when it wants another login.
   */
  valueAt(
    { crs, point: [x, y], resolution }: MapPoint,
    { rasterFunction, signal }: ValueAtOptions = {},
  ): Promise<PixelValue | undefined> | undefined {
    if (!this.service.capabilities.includes("Image")) {
      return undefined;
    }
    const spatialReference = { wkid: wkidOf(crs) };
    const parameters = {
      geometry: JSON.stringify({ x, y, spatialReference }),
      geometryType: "esriGeometryPoint",
      // Without the size, the server looks in its finest data, which takes long and is not what is
      // shown.
      pixelSize: JSON.stringify({ x: resolution, y: resolution, spatialReference }),
      ...ruleOf(rasterFunction),
      returnGeometry: false,
      returnCatalogItems: false,
    };
    return this.identify(parameters, signal).then(pixelOf);
  }
}
