import { copyEvent } from "./copy-event.js";

/**
 * Tells an element of an event that is somewhere else, such as the element of a layer of a click on
 * the map. It gets a copy, which does not bubble. What a listener does with the copy counts for the
 * original too: `stopPropagation()`, `stopImmediatePropagation()` and `preventDefault()`.
 *
 * @param element - The element.
 * @param type - The name of the event.
 * @param original - The browser's event, if there is one.
 * @param properties - What the copy has beside that of the original, such as where it is on the map.
 * @param stop - Keeps the original from others.
 * @defaultValue `stop`: `original.stopPropagation()`
 */
export function dispatchOn(
  element: EventTarget,
  type: string,
  original: Event | undefined,
  properties: Readonly<Record<string, unknown>>,
  stop: () => void = () => original?.stopPropagation(),
): void {
  const event = original
    ? copyEvent(type, original, { bubbles: false, composed: false })
    : new MouseEvent(type, { cancelable: true });
  for (const [name, value] of Object.entries(properties)) {
    Object.defineProperty(event, name, { value, enumerable: true });
  }
  for (const name of ["stopPropagation", "stopImmediatePropagation"] as const) {
    Object.defineProperty(event, name, {
      value: () => {
        stop();
        Event.prototype[name].call(event);
      },
    });
  }
  element.dispatchEvent(event);
  if (event.defaultPrevented) {
    original?.preventDefault();
  }
}
