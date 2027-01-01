import { Bounds, type LatLngExpression } from "leaflet";
import { featureOf, type LayerFeature } from "../feature-info.js";
import { isRecord } from "../is-record.js";
import { scaleAt } from "./grid.js";
import { drawnAt, idsOf, type Parameters, type ServiceInfo } from "./service.js";
import { ServiceLayer, type ServiceLayerOptions } from "./service-layer.js";

export interface ArcGISMapLayerOptions extends ServiceLayerOptions {
  /** The layers of the service to show, by id or name, separated by commas. */
  layers?: string | undefined;
  transparent?: boolean;
}

/** What to ask about a place. */
export interface IdentifyOptions {
  readonly queryLayers?: string | undefined;
  readonly tolerance?: number | undefined;
}

/** How large the map around a click is, in pixels. */
const CLICK_MAP_SIZE = 101;

/** A map service of ArcGIS, which has layers with features. */
export class ArcGISMapLayer extends ServiceLayer<ArcGISMapLayerOptions> {
  static override defaultOptions = {
    format: "png32",
    transparent: true,
    opacity: 1,
    // That of tiles.
    zIndex: 1,
  };

  protected override readonly imagePath = "/export";
  /** The ids in the option `layers`, if it is there. */
  #ids: readonly number[] | undefined;

  protected override prepare(info: ServiceInfo): "nothing" | "image" | "tiles" {
    const { layers, params } = this.options;
    this.#ids = layers === undefined ? undefined : idsOf(info, layers);
    if (this.#ids?.length === 0) {
      return "nothing";
    }
    return layers === undefined && params === undefined ? "tiles" : "image";
  }

  protected override imageParameters(dotsPerInch: number): Parameters {
    return {
      dpi: dotsPerInch,
      transparent: this.options.transparent ?? true,
      ...(this.#ids && { layers: `show:${this.#ids.join(",")}` }),
    };
  }

  /** The layers to ask, as the server wants them, or `undefined` for none. */
  #layersToAsk(info: ServiceInfo, queryLayers: string, scale: number): string | undefined {
    const isByName = queryLayers !== "visible" && queryLayers !== "top";
    if (!isByName && !this.#ids) {
      return "visible";
    }
    // `visible` is what the service shows when it is not told what to show.
    const ids = isByName ? idsOf(info, queryLayers) : drawnAt(info, this.#ids ?? [], scale);
    return ids.length === 0 ? undefined : `all:${ids.join(",")}`;
  }

  /**
   * Asks the server what is at a place.
   *
   * @returns The features, or `undefined` when nothing is shown there or the service cannot say.
   */
  askFeatures(
    latLng: LatLngExpression,
    { queryLayers = "visible", tolerance = 3 }: IdentifyOptions,
    signal: AbortSignal | undefined,
  ): Promise<readonly LayerFeature[]> | undefined {
    const place = this.shownAt(latLng);
    if (!place?.info.capabilities.includes("Query")) {
      return undefined;
    }
    const { info, map, zoom, point, resolution, wkid } = place;
    const layers = this.#layersToAsk(info, queryLayers, scaleAt(map, zoom));
    if (layers === undefined) {
      return undefined;
    }
    const half = (CLICK_MAP_SIZE / 2) * resolution;
    const around = new Bounds(point.subtract([half, half]), point.add([half, half]));
    const parameters = {
      geometry: `${point.x},${point.y}`,
      geometryType: "esriGeometryPoint",
      sr: wkid,
      mapExtent: [around.min.x, around.min.y, around.max.x, around.max.y].join(","),
      imageDisplay: `${CLICK_MAP_SIZE},${CLICK_MAP_SIZE},96`,
      tolerance,
      layers,
      returnGeometry: true,
      // Coastlines and the like can be very long. More than a pixel is not seen.
      maxAllowableOffset: resolution,
      returnFieldName: true,
      returnUnformattedValues: true,
    };
    return this.ask("/identify", parameters, signal).then(({ results }) => {
      const found = Array.isArray(results) ? results.filter(isRecord) : [];
      const top = found[0]?.["layerId"];
      return found
        .filter(({ layerId }) => queryLayers !== "top" || layerId === top)
        .map(featureOfResult);
    });
  }
}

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
