import { type DrawnOnPage, fromTop, type MapAdapter } from "@mapez/interactions";
import {
  Cartographic,
  type Cartesian3,
  type CesiumWidget,
  type ImageryLayer,
  type ImageryLayerCollection,
  Rectangle,
  SceneMode,
} from "cesium";
import { containerOf } from "../widget-of.js";
import { positionIn } from "./position-in.js";
import type { InteractionPosition, LayerPlace } from "./types.js";

/** Says how CesiumJS works, for the registry of a globe. */
export function cesiumAdapter(widget: CesiumWidget): MapAdapter<InteractionPosition, LayerPlace> {
  const container = containerOf(widget);
  return {
    container,
    positionOf: (event) => positionIn(widget, event),
    fromTop<T>(items: readonly T[], placeOf: (item: T) => LayerPlace, event: MouseEvent): T[] {
      const onPage: { readonly item: T; readonly place: DrawnOnPage }[] = [];
      const inScene: T[] = [];
      const onGround: { readonly item: T; readonly index: number }[] = [];
      for (const item of items) {
        const place = placeOf(item);
        if ("element" in place) {
          onPage.push({ item, place });
        } else if ("scene" in place) {
          // The last one that was added is on top, as for all else.
          inScene.unshift(item);
        } else {
          const { imagery } = place;
          const layer = typeof imagery === "function" ? imagery() : imagery;
          if (layer && isShownAt(layer, positionIn(widget, event).cartesian)) {
            onGround.push({ item, index: indexIn(widget, layer) });
          }
        }
      }
      onGround.sort((a, b) => b.index - a.index);
      return [
        // A canvas over the globe can be anywhere on the page, such as in a viewer around it.
        ...fromTop(onPage, ({ place }) => place, container.getRootNode()).map(({ item }) => item),
        ...inScene,
        ...onGround.flatMap(({ item, index }) => (index < 0 ? [] : [item])),
      ];
    },
    isStillAt({ cartesian, containerPoint: { x, y } }) {
      const now = cartesian && widget.scene.cartesianToCanvasCoordinates(cartesian);
      return !cartesian || (now !== undefined && Math.hypot(now.x - x, now.y - y) < 1);
    },
    isReady: () => !widget.isDestroyed() && widget.scene.mode !== SceneMode.MORPHING,
    // Buttons, credits and what else the app and CesiumJS have put there.
    isAboveLayers: (target) => target !== widget.canvas,
    // CesiumJS zooms to where it has seen the pointer last.
    needs: ({ type }) => type === "pointermove",
  };
}

/** The place of a layer among the others, or `-1` when it is not on the globe. */
function indexIn({ scene }: CesiumWidget, layer: ImageryLayer): number {
  // There are none without a globe.
  const layers: ImageryLayerCollection | undefined = scene.imageryLayers;
  return layers?.indexOf(layer) ?? -1;
}

/** Whether a layer has an image at a place. */
function isShownAt(layer: ImageryLayer, position: Cartesian3 | undefined): boolean {
  const place = position && Cartographic.fromCartesian(position);
  return (
    place !== undefined &&
    layer.show &&
    layer.ready &&
    Rectangle.contains(layer.rectangle, place) &&
    Rectangle.contains(layer.imageryProvider.rectangle, place)
  );
}
