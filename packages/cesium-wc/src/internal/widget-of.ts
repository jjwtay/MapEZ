import type { CesiumWidget } from "cesium";

/** A globe of CesiumJS: a `CesiumWidget`, or a `Viewer`, which has one. */
export type Globe =
  | CesiumWidget
  | {
      /** The globe of a `Viewer`. */
      readonly cesiumWidget: CesiumWidget;
    };

export const widgetOf = (globe: Globe): CesiumWidget =>
  "cesiumWidget" in globe ? globe.cesiumWidget : globe;

/** The element that a globe was made in. */
export function containerOf({ container }: CesiumWidget): HTMLElement {
  if (!(container instanceof HTMLElement)) {
    throw new TypeError("The container of a CesiumWidget has to be an HTML element.");
  }
  return container;
}
