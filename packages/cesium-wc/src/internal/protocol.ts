import type { Scene } from "cesium";

/** Method a map element provides to tell child layers where to add themselves. */
export const SCENE: unique symbol = Symbol("mapez.cesium-wc.scene");

/** An element that layer elements can be added to. */
export interface LayerParent {
  [SCENE](): Scene | undefined;
}

export const isLayerParent = (node: unknown): node is LayerParent =>
  typeof node === "object" && node !== null && SCENE in node;
