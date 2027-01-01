import type { GridLayerOptions, LatLngExpression } from "leaflet";
import type { LayerFeature } from "../internal/feature-info.js";
import {
  WMSWorkerLayer,
  type WMSWorkerLayerClient,
  type WMSWorkerPointMap,
} from "../internal/wms-worker-layer.js";
import { WorkerLayerElement } from "./worker-layer-element.js";

/**
 * `<leaflet-wms-worker-layer>`: a Leaflet `GridLayer` whose tiles are drawn by
 * a WMS server in a web worker, that of `@map-worker/wms`. Needs a
 * `client`, which is a property only, and `layers`.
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
export class WMSWorkerLayerElement<Hit = readonly LayerFeature[]> extends WorkerLayerElement<
  WMSWorkerLayer,
  WMSWorkerLayerClient,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-wms-worker-layer";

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
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `client` or `layers`.
   */
  protected override createLayer(): WMSWorkerLayer | undefined {
    const { client, drawn } = this;
    return client && drawn
      ? new WMSWorkerLayer(client, drawn, this.layerOptions<GridLayerOptions>())
      : undefined;
  }
}
