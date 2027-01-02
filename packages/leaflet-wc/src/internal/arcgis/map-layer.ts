import { ArcGISMap, type ArcGISService } from "@mapez/arcgis-client";
import type { LayerFeature } from "@mapez/client-core";
import type { LatLngExpression } from "leaflet";
import { namesIn } from "@mapez/element-core";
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

/** A map service of ArcGIS, which has layers with features. */
export class ArcGISMapLayer extends ServiceLayer<ArcGISMap, ArcGISMapLayerOptions> {
  protected override drawingOf(service: ArcGISService): ArcGISMap {
    const { layers, format, transparent, params } = this.options;
    return new ArcGISMap(service, { layers: namesIn(layers), format, transparent, params });
  }

  /**
   * Asks the server what is at a place.
   *
   * @returns The features, or `undefined` when nothing is shown there or the service cannot say.
   */
  askFeatures(
    latLng: LatLngExpression,
    { queryLayers, tolerance }: IdentifyOptions,
    signal: AbortSignal | undefined,
  ): Promise<readonly LayerFeature[]> | undefined {
    const shown = this.shownAt(latLng);
    const isWord = queryLayers === "visible" || queryLayers === "top";
    const asking = shown?.drawing.featuresAt(shown.place, {
      queryLayers: isWord ? queryLayers : namesIn(queryLayers),
      tolerance,
      signal,
    });
    return asking && this.answered(asking, []);
  }
}
