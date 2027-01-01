import type { InteractionTimes, InteractionType } from "@mapez/interactions";
import type { LatLng, Layer, LeafletMap, Point } from "leaflet";
import { interactionsOf } from "./interactions/interactions-of.js";
import type {
  HitTestContext,
  InteractionEvent,
  InteractionHandlers,
  InteractionPosition,
} from "./interactions/types.js";

const TYPES: readonly InteractionType[] = [
  "click",
  "dblclick",
  "contextmenu",
  "pointerdown",
  "pointerup",
  "pointerover",
  "pointermove",
  "pointerout",
];

/** Says what a layer has where. All of it is read when it is needed, since it can change. */
export interface HitSource extends InteractionTimes {
  /** What the layer is drawn on. */
  readonly element: () => Element | null | undefined;
  readonly hitTest: (context: HitTestContext) => unknown;
  /** Whether it has drawn something at a place, if it can tell. */
  readonly isDrawnAt: ((at: InteractionPosition) => boolean | undefined) | undefined;
  /** Whether the layers below and the map get the events too. */
  readonly passesOn: boolean;
}

/**
 * Adds a layer of Leaflet to the registry of its map. The layer fires the events of its hits, as far
 * as somebody listens to them, so that its popup and tooltip open too.
 *
 * @param layer - The layer.
 * @param map - The map that it is in.
 * @param source - Says what the layer has where.
 * @returns What takes the layer out of the registry again.
 */
export function addHits(layer: Layer, map: LeafletMap, source: HitSource): () => void {
  let eventAt: LatLng | undefined;
  const tell = (event: InteractionEvent): void => {
    eventAt = event.latlng;
    if (event.type === "click") {
      // Leaflet closes an open popup at a click on its layer. Here that can be on something else.
      layer.closePopup();
    }
    layer.fire(event.type, event, true);
  };
  if (!("getCenter" in layer)) {
    // Leaflet opens popups and tooltips there when it is not told where.
    Object.assign(layer, { getCenter: () => eventAt ?? map.getCenter() });
  }
  const on: InteractionHandlers = {};
  for (const type of TYPES) {
    Object.defineProperty(on, type, {
      get: () => (layer.listens(type, true) ? tell : undefined),
    });
  }
  const registration = interactionsOf(map).add({
    element: source.element,
    hitTest: (_point, context) => source.hitTest(context),
    get isDrawnAt() {
      const { isDrawnAt } = source;
      return isDrawnAt && ((_point: Point, at: InteractionPosition) => isDrawnAt(at));
    },
    on,
    get passesOn() {
      return source.passesOn;
    },
    get yieldAfter() {
      return source.yieldAfter;
    },
    get giveUpAfter() {
      return source.giveUpAfter;
    },
  });
  return () => registration.remove();
}
