/** What a copied event has in place of the original. */
type Changes = Readonly<Pick<PointerEventInit, "bubbles" | "composed" | "relatedTarget">>;

/** Copies the browser's event, with its position, keys and buttons, to dispatch it somewhere else. */
export function copyEvent(type: string, original: Event, changes: Changes = {}): Event {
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
