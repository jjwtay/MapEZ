import type { GridLayerOptions, LatLngExpression } from "leaflet";
import type { FeaturesAtOptions, LayerFeature } from "../internal/feature-info.js";
import { defineOptions, keepLayer } from "../internal/options.js";
import { parseNumber, parseString } from "../internal/parsers.js";
import {
  WMSWorkerLayer,
  type WMSWorkerLayerClient,
  type WMSWorkerLayerParams,
  type WMSWorkerPointMap,
} from "../internal/wms-worker-layer.js";
import { GridLayerElement } from "./grid-layer-element.js";

/**
 * `<leaflet-wms-worker-layer>`: a Leaflet `GridLayer` whose tiles are drawn by
 * a WMS server in a web worker, that of `@map-worker/wms`. Needs a
 * `client`, which is a property only, and `layers`.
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
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```ts
 * const worker = new MapWorker();
 * const polygons = await worker.addPlugin({ url: "/polygons.js", options: { name: "polygons" } });
 * const client = await worker.addProtocol(wms());
 * await client.addLayers(polygons);
 *
 * const layer = document.createElement("leaflet-wms-worker-layer");
 * layer.layers = "polygons";
 * layer.client = client;
 * pane.append(layer);
 * ```
 */
export class WMSWorkerLayerElement<Hit = readonly LayerFeature[]> extends GridLayerElement<
  WMSWorkerLayer,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-wms-worker-layer";

  /** The client of the worker that draws the tiles. A property only. */
  declare client: WMSWorkerLayerClient | undefined;
  /** Attribute `layers`: comma-separated WMS layer names. */
  declare layers: string | undefined;
  /** Attribute `styles`: comma-separated WMS style names, one for each layer. */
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
    defineOptions<WMSWorkerLayerElement, WMSWorkerLayer>(this, {
      client: { option: false },
      layers: {
        parse: parseString,
        option: false,
        update: (layer, layers) => layer.setParams({ layers: layers.split(",") }),
      },
      styles: {
        parse: parseString,
        option: false,
        update: (layer, styles) => layer.setParams({ styles: styles.split(",") }),
      },
      infoFormat: { parse: parseString, option: false, update: keepLayer },
      queryLayers: { parse: parseString, option: false, update: keepLayer },
      featureCount: { parse: parseNumber, option: false, update: keepLayer },
    });
  }

  /**
   * The map around a point as it is shown now, to ask what is there.
   *
   * @param latLng - The point, such as that of a click.
   * @returns The options of `getFeatureInfo` but for `infoFormat`, or
   * `undefined` while the element has no layer.
   *
   * @example
   * ```ts
   * const at = element.mapAt(event.latlng);
   * if (at) {
   *   const { answers } = await client.getFeatureInfo({ ...at, infoFormat: "text/html" });
   * }
   * ```
   */
  mapAt(latLng: LatLngExpression): WMSWorkerPointMap | undefined {
    return this.leaflet?.mapAt(latLng);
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
    return this.askFeatures(latLng, signal) ?? [];
  }

  /**
   * Asks the worker for a click.
   *
   * @param latLng - The place.
   * @param signal - Tells when the answer is not needed any more.
   * @returns The features, or `undefined` when the layer shows nothing there.
   */
  protected override askFeatures(
    latLng: LatLngExpression,
    signal?: AbortSignal,
  ): Promise<readonly LayerFeature[]> | undefined {
    return this.leaflet?.askFeatures(latLng, this, signal);
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `client` or `layers`.
   */
  protected override createLayer(): WMSWorkerLayer | undefined {
    const { client, layers, styles } = this;
    if (!client || !layers) {
      return undefined;
    }
    const params: WMSWorkerLayerParams = {
      layers: layers.split(","),
      ...(styles && { styles: styles.split(",") }),
    };
    return new WMSWorkerLayer(client, params, this.layerOptions<GridLayerOptions>());
  }
}
