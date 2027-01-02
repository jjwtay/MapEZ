import type { CesiumWidget } from "cesium";
import type { Place } from "./place.js";

/** Method a map element provides to tell child layers where to add themselves. */
export const WIDGET: unique symbol = Symbol("mapez.cesium-wc.widget");

/** An element that layer elements can be added to. */
export interface LayerParent {
  [WIDGET](): CesiumWidget | undefined;
}

export const isLayerParent = (node: unknown): node is LayerParent =>
  typeof node === "object" && node !== null && WIDGET in node;

/** What the tip of a popup is at. */
export interface Anchor {
  readonly place: Place;
  /** How many pixels above its place the tip is, so that it does not cover a marker. */
  readonly lift: number;
}

/** Method of a layer element that has a place of its own, where its popup opens. */
export const ANCHOR: unique symbol = Symbol("mapez.cesium-wc.anchor");

interface Anchored {
  [ANCHOR](): Anchor | undefined;
}

export const isAnchored = (node: object | undefined): node is Anchored =>
  node !== undefined && ANCHOR in node;
