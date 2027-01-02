import type { CesiumWidget } from "cesium";

/** Method a map element provides to tell child layers where to add themselves. */
export const WIDGET: unique symbol = Symbol("mapez.cesium-wc.widget");

/** An element that layer elements can be added to. */
export interface LayerParent {
  [WIDGET](): CesiumWidget | undefined;
}

export const isLayerParent = (node: unknown): node is LayerParent =>
  typeof node === "object" && node !== null && WIDGET in node;
