/** Method by which a parent element tells a child to bring its object up to date. */
export const SYNC: unique symbol = Symbol("mapez.element-core.sync");

/** An element that can bring its object up to date. */
export interface Syncable {
  /** Creates, replaces or removes the object, as it fits to where the element is. */
  [SYNC](): void;
}

/**
 * Says whether something can bring its object up to date.
 *
 * @param node - What to look at.
 * @returns Whether it can.
 */
export const isSyncable = (node: unknown): node is Syncable =>
  typeof node === "object" && node !== null && SYNC in node;

/**
 * Tells each child element to bring its object up to date.
 *
 * @param parent - The parent.
 */
export function syncChildren(parent: Element): void {
  for (const child of parent.children) {
    if (isSyncable(child)) {
      child[SYNC]();
    }
  }
}
