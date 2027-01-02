/** The class of an element that knows its tag name. */
export type NamedElementClass = CustomElementConstructor & {
  /** The tag name. */
  readonly elementName: string;
};

/**
 * Registers elements under their tag names. Names that are taken are left alone, so it can be called
 * more than once.
 *
 * @param elements - The classes of the elements.
 * @param registry - Where to register them.
 * @defaultValue `registry`: the global `customElements`.
 */
export function defineElements(
  elements: readonly NamedElementClass[],
  registry: Pick<CustomElementRegistry, "get" | "define"> = customElements,
): void {
  for (const element of elements) {
    if (!registry.get(element.elementName)) {
      registry.define(element.elementName, element);
    }
  }
}
