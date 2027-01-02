/** Where the events are, unless a test says something else: in the middle of the map. */
const AT = { bubbles: true, cancelable: true, composed: true, clientX: 400, clientY: 300 };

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

/** Presses a button, moves by some pixels and releases it, without the click that comes then. */
export function drag(on: Element, by: number, button = 0): void {
  const buttons = button === 2 ? 2 : 1;
  pointer(on, "pointerdown", { button, buttons });
  pointer(on, "pointermove", { buttons, clientX: 400 + by });
  pointer(on, "pointerup", { button, clientX: 400 + by });
}
