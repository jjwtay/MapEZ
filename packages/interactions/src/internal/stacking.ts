import type { DrawnOnPage } from "../types.js";

/** An element, and those around it up to the map's container, from the outside in. */
type Path = readonly Element[];

function pathOf(element: Element, root: Node): Path {
  const path: Element[] = [];
  for (let at: Element | null = element; at && at !== root; at = at.parentElement) {
    path.unshift(at);
  }
  return path;
}

/** The z-index that an element is stacked by. `auto` is stacked as 0. */
const zIndexOf = (element: Element): number =>
  Number.parseInt(getComputedStyle(element).zIndex, 10) || 0;

/** Compares two elements by where they part: by the z-index, and then by their order on the page. */
function compare(a: Path, b: Path): number {
  const index = a.findIndex((element, at) => element !== b[at]);
  const [one, other] = [a[index], b[index]];
  if (!one || !other) {
    // One is inside of the other, and is painted on top of it.
    return b.length - a.length;
  }
  const isAfter = one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_PRECEDING;
  return zIndexOf(other) - zIndexOf(one) || (isAfter ? -1 : 1);
}

/**
 * Sorts what is in a map from top to bottom, as the page shows it: by the z-index, and then by the
 * order on the page. It is for the `fromTop` of a {@link MapAdapter}.
 *
 * @typeParam T - What is sorted.
 * @param items - What to sort.
 * @param placeOf - Gives the element of an item.
 * @param root - What the elements have to be in, such as the map's container.
 * @returns The items whose element is in it.
 */
export function fromTop<T>(
  items: readonly T[],
  placeOf: (item: T) => DrawnOnPage,
  root: Node,
): T[] {
  const found = items.flatMap((item) => {
    const { element: given } = placeOf(item);
    const element = typeof given === "function" ? given() : given;
    return element && root.contains(element) ? [{ item, path: pathOf(element, root) }] : [];
  });
  found.sort((a, b) => compare(a.path, b.path));
  return found.map(({ item }) => item);
}
