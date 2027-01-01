import type { EventPosition, MapAdapter } from "../src/index.js";

/** Where an event is on the invented map. */
export interface Spot extends EventPosition {
  /** How many tiles to the right and down, which is how this map counts. */
  readonly tile: readonly [x: number, y: number];
}

/** A layer of the invented map has a level, and is not on the page. */
export interface Level {
  readonly level: number;
}

export const AT = { bubbles: true, cancelable: true, composed: true, clientX: 100, clientY: 50 };

/** A map of a library that nobody knows. It listens on its own canvas, as CesiumJS does. */
export function inventedMap(changes: Partial<MapAdapter<Spot, Level>> = {}) {
  const container = document.createElement("div");
  const canvas = document.createElement("canvas");
  const button = document.createElement("button");
  container.append(canvas, button);
  document.body.append(container);
  /** What the library has noticed. */
  const noticed: string[] = [];
  for (const type of [
    "click",
    "dblclick",
    "contextmenu",
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointerover",
    "pointerout",
  ]) {
    canvas.addEventListener(type, () => noticed.push(type));
  }
  const removal = new EventTarget();
  const adapter: MapAdapter<Spot, Level> = {
    container,
    positionOf: (originalEvent) => {
      const { clientX: x, clientY: y } = originalEvent;
      return { containerPoint: { x, y }, originalEvent, tile: [x / 50, y / 50] };
    },
    fromTop: (items, placeOf) => {
      const found = items.filter((item) => placeOf(item).level >= 0);
      found.sort((a, b) => placeOf(b).level - placeOf(a).level);
      return found;
    },
    isStillAt: () => true,
    onRemove: (stop) => {
      removal.addEventListener("remove", stop);
      return () => removal.removeEventListener("remove", stop);
    },
    ...changes,
  };
  return {
    /** What an app has of the map. */
    map: { name: "invented" },
    adapter,
    canvas,
    button,
    container,
    noticed,
    remove: () => removal.dispatchEvent(new Event("remove")),
  };
}

export function click(on: Element, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent("click", { ...AT, detail: 1, ...init });
  on.dispatchEvent(event);
  return event;
}

export function pointer(on: Element, type: string, init: PointerEventInit = {}): PointerEvent {
  const event = new PointerEvent(type, { ...AT, pointerId: 1, pointerType: "mouse", ...init });
  on.dispatchEvent(event);
  return event;
}

/** Presses, moves by some pixels, releases, and clicks as the browser does after that. */
export function drag(on: Element, by: number): void {
  pointer(on, "pointerdown", { buttons: 1 });
  pointer(on, "pointermove", { buttons: 1, clientX: 100 + by });
  pointer(on, "pointerup", { clientX: 100 + by });
  click(on, { clientX: 100 + by });
}

export function tap(on: Element): void {
  pointer(on, "pointerdown", { pointerType: "touch" });
  pointer(on, "pointerup", { pointerType: "touch" });
  click(on);
}
