import type { LayerGroup, Map as LeafletMap, Renderer } from "leaflet";

/**
 * Where a layer element should add its layer: the map, the pane to put it in
 * (`undefined` for the layer's own `pane` option), and the group and the
 * renderer that it is in, if any.
 */
export interface LayerTarget {
  readonly map: LeafletMap;
  readonly pane: string | undefined;
  readonly group?: LayerGroup | undefined;
  readonly renderer?: Renderer | undefined;
}

/** Method a parent element provides to tell child layers where to add themselves. */
export const LAYER_TARGET: unique symbol = Symbol("mapez.leaflet-wc.layerTarget");

/** An element that layer elements can be added to: a map, a pane, a group or a renderer. */
export interface LayerParent {
  [LAYER_TARGET](): LayerTarget | undefined;
}

/**
 * Method of a layer element that sets its `hidden` to what the map shows, after somebody else, such
 * as a layers control, has added the layer to the map or removed it.
 */
export const MATCH_MAP: unique symbol = Symbol("mapez.leaflet-wc.matchMap");

export const isLayerParent = (node: unknown): node is LayerParent =>
  typeof node === "object" && node !== null && LAYER_TARGET in node;

/** Where the parent of an element tells it to add its layer. */
export const targetOf = ({ parentElement: parent }: Element): LayerTarget | undefined =>
  isLayerParent(parent) ? parent[LAYER_TARGET]() : undefined;

export const isSameTarget = (a: LayerTarget | undefined, b: LayerTarget | undefined): boolean =>
  a?.map === b?.map && a?.pane === b?.pane && a?.group === b?.group && a?.renderer === b?.renderer;

/** The map that an element is in directly, or in a pane, but not in a group or a renderer. */
export const mapOf = (target: LayerTarget | undefined): LeafletMap | undefined =>
  target?.group || target?.renderer ? undefined : target?.map;

/** Method of a marker element that gives its marker the icon that it has to have now. */
export const MATCH_ICON: unique symbol = Symbol("mapez.leaflet-wc.matchIcon");

/** An element that icon elements can be in: a marker. */
export interface IconParent {
  [MATCH_ICON](): void;
}

export const isIconParent = (node: unknown): node is IconParent =>
  typeof node === "object" && node !== null && MATCH_ICON in node;
