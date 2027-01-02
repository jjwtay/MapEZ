import type { Map as LeafletMap } from "leaflet";

/**
 * Where a layer element should add its layer: the map, and the pane to put it
 * in (`undefined` for the layer's own `pane` option).
 */
export interface LayerTarget {
  readonly map: LeafletMap;
  readonly pane: string | undefined;
}

/** Method a parent element provides to tell child layers where to add themselves. */
export const LAYER_TARGET: unique symbol = Symbol("mapez.leaflet-wc.layerTarget");

/** An element that layer elements can be added to: a map or a pane. */
export interface LayerParent {
  [LAYER_TARGET](): LayerTarget | undefined;
}

export const isLayerParent = (node: unknown): node is LayerParent =>
  typeof node === "object" && node !== null && LAYER_TARGET in node;
