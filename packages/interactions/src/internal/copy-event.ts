/**
 * Copies the browser's event, with its position, keys and buttons, to dispatch it somewhere else.
 *
 * @param type - The name of the new event.
 * @param original - The event to copy.
 * @param changes - What the copy has in place of the original.
 * @returns The copy. It is a `PointerEvent` or a `KeyboardEvent` if the original is one, and a
 * `MouseEvent` otherwise.
 */
export function copyEvent(
  type: string,
  original: Event,
  changes: Readonly<Pick<PointerEventInit, "bubbles" | "composed" | "relatedTarget">> = {},
): Event {
  // The constructors read their options by name, and an event has them all.
  const init = new Proxy(original, {
    get: (event, name) => Reflect.get(Object.hasOwn(changes, name) ? changes : event, name),
  });
  if (original instanceof KeyboardEvent) {
    return new KeyboardEvent(type, init);
  }
  return original instanceof PointerEvent
    ? new PointerEvent(type, init)
    : new MouseEvent(type, init);
}
