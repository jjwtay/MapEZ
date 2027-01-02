import { defineOptions, keepObject, parseNumber, parseString } from "@mapez/element-core";
import type { LatLngExpression } from "leaflet";
import type { LayerFeature } from "@mapez/client-core";
import type { FeaturesAtOptions } from "../internal/feature-info.js";
import type { WorkerLayer, WorkerLayerParams } from "../internal/worker-layer.js";
import { GridLayerElement } from "./grid-layer-element.js";

/**
 * The base class of the elements whose tiles a server in a web worker draws.
 *
 * Several elements can share a client. The worker stays yours: removing the
 * element does not close it.
 *
 * `layers` and `styles` update the existing tiles. So does the worker, when it
 * says that images are outdated: just the tiles in that area are drawn again,
 * and show the old image until then. A `client` replaces the layer.
 *
 * With a listener for `click` or `contextmenu`, the element asks the worker
 * what is there. The `hit` of the event is a list of {@link LayerFeature}, the
 * topmost first. When there are none, the event goes on to the layers below.
 *
 * @typeParam T - The Leaflet layer the element manages.
 * @typeParam Client - The client of the worker.
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 */
export abstract class WorkerLayerElement<
  T extends WorkerLayer = WorkerLayer,
  Client = unknown,
  Hit = readonly LayerFeature[],
> extends GridLayerElement<T, Hit> {
  /** The client of the worker that draws the tiles. A property only. */
  declare client: Client | undefined;
  /** Attribute `layers`: comma-separated names of layers, the first at the bottom. */
  declare layers: string | undefined;
  /** Attribute `styles`: comma-separated names of styles, one for each layer. */
  declare styles: string | undefined;
  /**
   * Attribute `info-format`: the format to ask for when the layer is clicked.
   *
   * @defaultValue `"application/geo+json"`
   */
  declare infoFormat: string | undefined;
  /**
   * Attribute `query-layers`: comma-separated names of the layers to ask when
   * the layer is clicked. The default is all of `layers` that can be queried.
   */
  declare queryLayers: string | undefined;
  /**
   * Attribute `feature-count`: how many features each layer gives at most.
   *
   * @defaultValue `10`
   */
  declare featureCount: number | undefined;

  static {
    defineOptions<WorkerLayerElement, WorkerLayer>(this, {
      client: { option: false },
      layers: {
        parse: parseString,
        option: false,
        onlyChanges: true,
        update: (layer, layers) => layer.setParams({ layers: layers.split(",") }),
      },
      styles: {
        parse: parseString,
        option: false,
        onlyChanges: true,
        update: (layer, styles) => layer.setParams({ styles: styles.split(",") }),
      },
      infoFormat: { parse: parseString, option: false, update: keepObject },
      queryLayers: { parse: parseString, option: false, update: keepObject },
      featureCount: { parse: parseNumber, option: false, update: keepObject },
    });
  }

  /**
   * Asks the worker what is at a place, as a click does.
   *
   * @param latLng - The place.
   * @param options - A `signal` to stop it. The context of a `hitTest` has one.
   * @returns The features, or none where the layer shows nothing or the client has no `getFeatureInfo`.
   *
   * @example
   * ```ts
   * class RoadLayer extends WMSWorkerLayerElement {
   *   async hitTest(point, context) {
   *     const features = await this.featuresAt(context.latlng, context);
   *     const roads = features.filter(({ properties }) => properties.kind === "road");
   *     return roads.length > 0 && roads;
   *   }
   * }
   * ```
   */
  async featuresAt(
    latLng: LatLngExpression,
    { signal }: FeaturesAtOptions = {},
  ): Promise<readonly LayerFeature[]> {
    return this.askServer(latLng, signal) ?? [];
  }

  /**
   * Asks the worker for a click.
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

  /** What to draw, or `undefined` without `layers`. */
  protected get drawn(): WorkerLayerParams | undefined {
    const { layers, styles } = this;
    return layers
      ? { layers: layers.split(","), ...(styles && { styles: styles.split(",") }) }
      : undefined;
  }
}
