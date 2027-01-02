import {
  type DrawnOnPage,
  fromTop,
  type InteractionType,
  type MapAdapter,
} from "@mapez/interactions";
import type { Map as LeafletMap } from "leaflet";
import { hasView } from "../has-view.js";
import type { InteractionPosition } from "./types.js";

/** What is in the map, but above all layers. */
const ABOVE_LAYERS = ".leaflet-control, .leaflet-popup";

/** Says how Leaflet works, for the registry of a map. */
export function leafletAdapter(map: LeafletMap): MapAdapter<InteractionPosition, DrawnOnPage> {
  const container = map.getContainer();

  /** The marker or shape of Leaflet that an event is on. */
  const interactiveAt = ({ target }: Event): Element | undefined => {
    const element = target instanceof Element && target.closest(".leaflet-interactive");
    // Leaflet gives the container this class too, over a shape on its own canvas.
    return element && element !== container ? element : undefined;
  };

  /** Whether somebody listens to an event of a marker or shape, as far as Leaflet knows it. */
  const isListening = (element: Element, type: InteractionType): boolean => {
    let isKnown = false;
    let isHeard = false;
    map.eachLayer((layer) => {
      if ("getElement" in layer && typeof layer.getElement === "function") {
        const own: unknown = layer.getElement();
        if (own === element) {
          isKnown = true;
          isHeard = layer.listens(type, true);
        }
      }
    });
    return isHeard || !isKnown;
  };

  return {
    container,
    positionOf(originalEvent) {
      const containerPoint = map.pointerEventToContainerPoint(originalEvent);
      const layerPoint = map.containerPointToLayerPoint(containerPoint);
      const latlng = map.layerPointToLatLng(layerPoint);
      return { map, latlng, containerPoint, layerPoint, originalEvent };
    },
    fromTop: (items, placeOf) => fromTop(items, placeOf, container),
    isStillAt: ({ latlng, containerPoint }) =>
      map.latLngToContainerPoint(latlng).distanceTo(containerPoint) < 1,
    isReady: () => hasView(map),
    isAboveLayers: (target) => target.closest(ABOVE_LAYERS) !== null,
    ownAt(event, type) {
      const element = interactiveAt(event);
      return element && (type === undefined || isListening(element, type))
        ? { element }
        : undefined;
    },
    endsDrag: (event, hasMoved) =>
      // Leaflet drags nothing with the right button, and opens a menu however the pointer has moved.
      event.type !== "contextmenu" &&
      Boolean(
        map.dragging?.moved() ||
        map.boxZoom?.moved() ||
        (hasMoved && interactiveAt(event) !== undefined),
      ),
    makesDoubleClicks: true,
    onRemove(listener) {
      map.on("unload", listener);
      return () => map.off("unload", listener);
    },
  };
}
