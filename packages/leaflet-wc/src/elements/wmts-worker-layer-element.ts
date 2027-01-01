import type { GridLayerOptions } from "leaflet";
import type { LayerFeature } from "../internal/feature-info.js";
import { defineOptions } from "../internal/options.js";
import { parseString } from "../internal/parsers.js";
import type { WMTSGrid } from "../internal/tile-grids.js";
import { WMTSWorkerLayer, type WMTSWorkerLayerClient } from "../internal/wmts-worker-layer.js";
import { WorkerLayerElement } from "./worker-layer-element.js";

/**
 * `<leaflet-wmts-worker-layer>`: a Leaflet `GridLayer` whose tiles are drawn by
 * a WMTS server in a web worker, that of `@map-worker/wmts`. Needs a
 * `client`, which is a property only, and `layers`.
 *
 * In web mercator, no more is needed. For layers that are in several grids, and
 * for a map in another reference system, set the `grid`.
 *
 * @typeParam Hit - What `hitTest` gives, for a class that has its own.
 *
 * @example
 * ```ts
 * const worker = new MapWorker();
 * const polygons = await worker.addPlugin({ url: "/polygons.js", options: { name: "polygons" } });
 * const client = await worker.addProtocol(wmts());
 * await client.addLayers(polygons);
 *
 * const layer = document.createElement("leaflet-wmts-worker-layer");
 * layer.layers = "polygons";
 * layer.client = client;
 * pane.append(layer);
 * ```
 */
export class WMTSWorkerLayerElement<Hit = readonly LayerFeature[]> extends WorkerLayerElement<
  WMTSWorkerLayer,
  WMTSWorkerLayerClient,
  Hit
> {
  /** The element's tag name. */
  static readonly elementName: string = "leaflet-wmts-worker-layer";

  /**
   * Attribute `grid`: the grid of the tiles, if the layers are in several or
   * the map is not in web mercator. As a property, take the grid itself, such
   * as one of `@wmts-ts/grid`. The element then finds the levels that fit to
   * the zooms of the map, and the size of the tiles. With its name, the zoom of
   * the map has to be the position of the level, and `tile-size` that of the
   * grid.
   */
  declare grid: string | WMTSGrid | undefined;

  static {
    defineOptions<WMTSWorkerLayerElement, WMTSWorkerLayer>(this, {
      grid: { parse: parseString, option: false },
    });
  }

  /**
   * Creates the layer from the element's options.
   *
   * @returns The layer, or `undefined` without a `client` or `layers`.
   */
  protected override createLayer(): WMTSWorkerLayer | undefined {
    const { client, drawn, grid } = this;
    return client && drawn
      ? new WMTSWorkerLayer(client, grid, drawn, this.layerOptions<GridLayerOptions>())
      : undefined;
  }
}
