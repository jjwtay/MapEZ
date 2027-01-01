import {
  featureOf,
  imageAround,
  type LayerFeature,
  type MapPoint,
  metersPerUnit,
} from "@mapez/client-core";
import type {
  ArcGISMapOptions,
  ArcGISService,
  ArcGISSublayer,
  FeaturesAtOptions,
} from "../types.js";
import { ArcGISDrawing, wkidOf } from "./drawing.js";
import { isRecord } from "./is-record.js";
import { isShownAt } from "./service.js";

/** The ids of layers that are given by id or name. */
const idsOf = (
  sublayers: readonly ArcGISSublayer[],
  layers: readonly (number | string)[],
): readonly number[] =>
  layers.map((wanted) => {
    const found = sublayers.find(
      ({ id, name }) => String(id) === String(wanted) || name === wanted,
    );
    if (!found) {
      throw new Error(`The ArcGIS service has no layer "${wanted}"`);
    }
    return found.id;
  });

/**
 * The layers that are drawn at a scale when some ids are asked for. A group stands for all that is in
 * it, also for what the service hides at first.
 */
function drawnAt(
  sublayers: readonly ArcGISSublayer[],
  ids: readonly number[],
  scale: number,
): readonly number[] {
  const drawn = ids.flatMap((id) => {
    const layer = sublayers.find((one) => one.id === id);
    if (!layer || !isShownAt(layer, scale)) {
      return [];
    }
    return layer.children.length === 0 ? [id] : drawnAt(sublayers, layer.children, scale);
  });
  return [...new Set(drawn)];
}

/** How many inches there are in a meter, as ArcGIS counts them. */
const INCHES = 39.37;

/** The scale that ArcGIS shows layers by, such as 50000 for 1:50000. */
const scaleOf = ({
  crs,
  resolution,
  metersPerUnit: length = metersPerUnit(crs),
}: MapPoint): number => resolution * length * 96 * INCHES;

/** The names that the id of a feature most often has. */
const ID_NAME = /^(objectid|fid|oid)$/i;

function featureOfResult(result: Readonly<Record<string, unknown>>): LayerFeature {
  const { layerName, attributes } = result;
  const properties = isRecord(attributes) ? attributes : {};
  const [, id] = Object.entries(properties).find(([name]) => ID_NAME.test(name)) ?? [];
  return featureOf({
    layer: typeof layerName === "string" ? layerName : undefined,
    id: typeof id === "string" || typeof id === "number" ? id : undefined,
    properties,
    source: result,
  });
}

/**
 * What a map shows of a map service, whose address ends in `/MapServer`.
 *
 * @example
 * ```ts
 * import { imageAround, pointIn } from "@mapez/client-core";
 * import { ArcGISMap, loadImage, loadService } from "@mapez/arcgis-client";
 *
 * const service = await loadService("https://example.com/arcgis/rest/services/Roads/MapServer");
 * const map = new ArcGISMap(service, { layers: ["Traffic"] });
 * const point = pointIn("EPSG:3857", { lat: 52, lng: 5 });
 * const place = { crs: "EPSG:3857", point, resolution: 10 };
 * const image = await loadImage(map.imageUrl(imageAround(place)));
 * const features = await map.featuresAt(place);
 * ```
 */
export class ArcGISMap extends ArcGISDrawing {
  readonly shownBy: "nothing" | "image" | "tiles";
  readonly #options: ArcGISMapOptions;
  /** The ids of `layers`, if it is there. */
  readonly #ids: readonly number[] | undefined;

  /**
   * @param service - The service, of {@link loadService}.
   * @param options - What to show of it.
   * @throws When the service does not have one of the `layers`.
   */
  constructor(service: ArcGISService, options: ArcGISMapOptions = {}) {
    super(service, options);
    const { layers, params } = options;
    this.#options = options;
    this.#ids = layers && idsOf(service.sublayers, layers);
    const isWhole = layers === undefined && params === undefined;
    this.shownBy = this.#ids?.length === 0 ? "nothing" : isWhole ? "tiles" : "image";
  }

  /** @internal */
  protected override imageOf(dotsPerInch: number) {
    const { format = "png32", transparent = true } = this.#options;
    return {
      path: "/export",
      parameters: {
        format,
        dpi: dotsPerInch,
        transparent,
        ...(this.#ids && { layers: `show:${this.#ids.join(",")}` }),
      },
    };
  }

  /** The layers to ask, as the server wants them, or `undefined` for none. */
  #layersToAsk(queryLayers: FeaturesAtOptions["queryLayers"], place: MapPoint): string | undefined {
    const { sublayers } = this.service;
    const isGiven = typeof queryLayers === "object";
    if (!isGiven && !this.#ids) {
      // It is what the service shows when it is not told what to show.
      return "visible";
    }
    const ids = isGiven
      ? idsOf(sublayers, queryLayers)
      : drawnAt(sublayers, this.#ids ?? [], scaleOf(place));
    return ids.length === 0 ? undefined : `all:${ids.join(",")}`;
  }

  /**
   * Asks the server what is at a place.
   *
   * @param place - The place as the map shows it.
   * @param options - Which layers to ask, and how close.
   * @returns The features, the topmost first, where an empty list is none. Or `undefined` at once when
   * none of the layers is shown at the scale, or the service cannot say what is where.
   * @throws When the service does not have one of the `queryLayers`, or the reference system has no EPSG
   * code. The promise is rejected when the server cannot be asked or has an error, with a
   * {@link RefusedError} when it wants another login.
   */
  featuresAt(
    place: MapPoint,
    { queryLayers = "visible", tolerance = 3, signal }: FeaturesAtOptions = {},
  ): Promise<readonly LayerFeature[]> | undefined {
    if (!this.service.capabilities.includes("Query")) {
      return undefined;
    }
    const layers = this.#layersToAsk(queryLayers, place);
    if (layers === undefined) {
      return undefined;
    }
    const { box, width, height } = imageAround(place);
    const parameters = {
      geometry: place.point.join(","),
      geometryType: "esriGeometryPoint",
      sr: wkidOf(place.crs),
      mapExtent: box.join(","),
      imageDisplay: `${width},${height},96`,
      tolerance,
      layers,
      returnGeometry: true,
      // Coastlines and the like can be very long. More than a pixel is not seen.
      maxAllowableOffset: place.resolution,
      returnFieldName: true,
      returnUnformattedValues: true,
    };
    return this.identify(parameters, signal).then(({ results }) => {
      const found = Array.isArray(results) ? results.filter(isRecord) : [];
      const top = found[0]?.["layerId"];
      return found
        .filter(({ layerId }) => queryLayers !== "top" || layerId === top)
        .map(featureOfResult);
    });
  }
}
