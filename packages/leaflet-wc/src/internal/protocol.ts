import type { Map as LeafletMap } from "leaflet";

/**
 * Where a layer element should add its layer: the map, and the pane to put it
 * in (`undefined` for the layer's own `pane` option).
 */
export interface LayerTarget {
  readonly map: LeafletMap;
  readonly pane: string | undefined;
}

/** Method by which a parent element tells a child to bring its Leaflet object up to date. */
export const SYNC: unique symbol = Symbol("mapez.leaflet-wc.sync");

/** Method a parent element provides to tell child layers where to add themselves. */
export const LAYER_TARGET: unique symbol = Symbol("mapez.leaflet-wc.layerTarget");

/** An element that can bring its Leaflet object up to date. */
export interface Syncable {
  [SYNC](): void;
}

/** An element that layer elements can be added to: a map or a pane. */
export interface LayerParent {
  [LAYER_TARGET](): LayerTarget | undefined;
}

export const isSyncable = (node: unknown): node is Syncable =>
  typeof node === "object" && node !== null && SYNC in node;

export const isLayerParent = (node: unknown): node is LayerParent =>
  typeof node === "object" && node !== null && LAYER_TARGET in node;

/** Tells each child element to bring its Leaflet object up to date. */
export function syncChildren(parent: Element): void {
  for (const child of parent.children) {
    if (isSyncable(child)) {
      child[SYNC]();
    }
  }
}
