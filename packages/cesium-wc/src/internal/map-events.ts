import { dispatchOn, type InteractionType } from "@mapez/interactions";
import type { CesiumWidget } from "cesium";
import { positionIn } from "./interactions/position-in.js";
import { containerOf } from "./widget-of.js";

const TYPES: readonly InteractionType[] = [
  "pointerover",
  "pointermove",
  "pointerout",
  "pointerdown",
  "pointerup",
  "click",
  "dblclick",
  "contextmenu",
];
/** Comes so often that its place is looked for only if somebody wants to know it. */
const OFTEN: ReadonlySet<string> = new Set(["pointerover", "pointermove", "pointerout"]);
const PLACE = ["latlng", "cartesian", "containerPoint"] as const;

/** How far the pointer can move between press and release for a click. */
const CLICK_TOLERANCE = 3;

/**
 * Gives an element the events of a globe, with where on the globe they are. A `click` or `contextmenu`
 * that only ends a drag is none for it.
 *
 * @param element - The element of the map.
 * @param widget - The globe, which can be one of the app that is somewhere else on the page.
 * @param isListening - Says whether somebody listens to an event of the element.
 * @param signal - Ends it.
 */
export function listenToGlobe(
  element: HTMLElement,
  widget: CesiumWidget,
  isListening: (type: string) => boolean,
  signal: AbortSignal,
): void {
  const container = containerOf(widget);
  let press: { id: number; button: number; x: number; y: number; hasMoved: boolean } | undefined;
  const endsDrag = ({ type, detail, button }: MouseEvent): boolean =>
    press?.hasMoved === true &&
    ((type === "click" && detail > 0) ||
      (type === "contextmenu" && button === 2 && press.button === 2));
  const isOnGlobe = ({ target }: Event): boolean => target === widget.canvas;

  const onPointer = (event: PointerEvent): void => {
    const { type, pointerId: id, button, clientX: x, clientY: y } = event;
    if (type === "pointerdown") {
      press = { id, button, x, y, hasMoved: false };
    } else if (press?.id === id) {
      press.hasMoved ||= Math.abs(x - press.x) + Math.abs(y - press.y) >= CLICK_TOLERANCE;
    }
  };
  for (const type of ["pointerdown", "pointermove"] as const) {
    container.addEventListener(type, onPointer, { capture: true, signal });
  }

  /** Says where the event is, on its way to the element. */
  const addPlace = (event: MouseEvent): void => {
    if (!isOnGlobe(event)) {
      return;
    }
    if (!OFTEN.has(event.type)) {
      positionIn(widget, event);
    }
    for (const name of PLACE) {
      Object.defineProperty(event, name, {
        get: () => positionIn(widget, event)[name],
        enumerable: true,
        configurable: true,
      });
    }
  };
  /** Keeps the end of a drag from the element, after CesiumJS has prevented the browser's menu. */
  const stopDrag = (event: MouseEvent): void => {
    if (endsDrag(event)) {
      event.stopPropagation();
    }
  };
  /** Tells the element, which the event does not come to by itself. */
  const passOn = (event: MouseEvent): void => {
    if (isOnGlobe(event) && !endsDrag(event) && isListening(event.type)) {
      const { latlng, cartesian, containerPoint } = positionIn(widget, event);
      dispatchOn(element, event.type, event, { latlng, cartesian, containerPoint });
    }
  };
  // The events of a globe that is somewhere else on the page stay as they are.
  const isInside = element.contains(container);
  for (const type of TYPES) {
    if (isInside) {
      element.addEventListener(type, addPlace, { capture: true, signal });
      widget.canvas.addEventListener(type, stopDrag, { signal });
    } else {
      container.addEventListener(type, passOn, { signal });
    }
  }
}
