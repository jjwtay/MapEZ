/** How deep lists and objects are looked at, such as the rings of polygons. */
const DEPTH = 5;

const isPlain = (value: object): value is Readonly<Record<string, unknown>> => {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * What is in a value, to compare others with it later. A page can change a list that it has set, so
 * the list itself does not tell.
 *
 * @returns A copy. That of an object of a class is like no other value, since it can change without
 * a sign.
 */
export function copyOf(value: unknown, depth: number = DEPTH): unknown {
  if (typeof value !== "object" || value === null) {
    return value;
  }
  if (depth > 0 && Array.isArray(value)) {
    return value.map((item) => copyOf(item, depth - 1));
  }
  if (depth > 0 && isPlain(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, copyOf(item, depth - 1)]),
    );
  }
  return Symbol("unknown");
}

/** Whether a value has the same in it as one that was copied with {@link copyOf}. */
export function isSame(copy: unknown, value: unknown): boolean {
  if (typeof copy !== "object" || copy === null || typeof value !== "object" || value === null) {
    return Object.is(copy, value);
  }
  if (Array.isArray(copy) || Array.isArray(value)) {
    return (
      Array.isArray(copy) &&
      Array.isArray(value) &&
      copy.length === value.length &&
      copy.every((item, index) => isSame(item, value[index]))
    );
  }
  const items = Object.entries(copy);
  return (
    isPlain(value) &&
    items.length === Object.keys(value).length &&
    items.every(([key, item]) => isSame(item, value[key]))
  );
}
