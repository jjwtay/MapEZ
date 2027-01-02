/** Where the children of an element are now, and what brings new ones there. */
interface Moved {
  readonly content: HTMLElement;
  readonly observer: MutationObserver;
}

const moved = new WeakMap<HTMLElement, Moved>();

/** Where the content is, if a node is a child of it. */
const contentWith = (element: HTMLElement, child: Node | null): HTMLElement | undefined => {
  const content = moved.get(element)?.content;
  return child && child.parentNode === content ? content : undefined;
};

const TEXTS = ["textContent", "innerHTML", "innerText"] as const;

/**
 * Lets the children of an element be shown somewhere else, such as in a popup over a map, while the
 * element still seems to have them. Call it once for the class, and then {@link takeContent} and
 * {@link returnContent} for an element.
 *
 * While the children are somewhere else, `replaceChildren`, `textContent`, `innerHTML` and `innerText`
 * of the element are about them. So are `removeChild`, `insertBefore` and `replaceChild`, which React
 * uses. Members that look for children, such as `firstChild`, `children` and `querySelector`, do not
 * find them.
 *
 * @param elementClass - The class of the elements.
 *
 * @example
 * ```ts
 * class NoteElement extends HTMLElement {
 *   static {
 *     defineContent(this);
 *   }
 * }
 * ```
 */
export function defineContent(elementClass: { readonly prototype: HTMLElement }): void {
  const { prototype } = elementClass;
  const base: HTMLElement = Object.getPrototypeOf(prototype);

  /** Where new content goes. What was added to the element just now, and is not there yet, is old. */
  const emptied = (element: HTMLElement): HTMLElement | undefined => {
    const content = moved.get(element)?.content;
    if (content) {
      base.replaceChildren.call(element);
    }
    return content;
  };

  const methods = {
    replaceChildren(this: HTMLElement, ...nodes: (Node | string)[]): void {
      const content = emptied(this);
      if (content) {
        content.replaceChildren(...nodes);
      } else {
        base.replaceChildren.call(this, ...nodes);
      }
    },
    removeChild(this: HTMLElement, child: Node): Node {
      const content = contentWith(this, child);
      return content ? content.removeChild(child) : base.removeChild.call(this, child);
    },
    insertBefore(this: HTMLElement, node: Node, child: Node | null): Node {
      const content = contentWith(this, child);
      return content
        ? content.insertBefore(node, child)
        : base.insertBefore.call(this, node, child);
    },
    replaceChild(this: HTMLElement, node: Node, child: Node): Node {
      const content = contentWith(this, child);
      return content
        ? content.replaceChild(node, child)
        : base.replaceChild.call(this, node, child);
    },
  };
  for (const [name, value] of Object.entries(methods)) {
    Object.defineProperty(prototype, name, { value, configurable: true, writable: true });
  }

  for (const name of TEXTS) {
    Object.defineProperty(prototype, name, {
      configurable: true,
      get(this: HTMLElement): string {
        const own: unknown = Reflect.get(base, name, this);
        return `${moved.get(this)?.content[name] ?? ""}${typeof own === "string" ? own : ""}`;
      },
      set(this: HTMLElement, text: string | null) {
        const content = emptied(this);
        if (content) {
          Reflect.set(content, name, text);
        } else {
          Reflect.set(base, name, text, this);
        }
      },
    });
  }
}

/**
 * Moves the children of an element into a new `<div>`, to which all changes of them go until
 * {@link returnContent}. The class of the element needs {@link defineContent}.
 *
 * @param element - The element.
 * @returns The `<div>`, to be shown where the children should be.
 */
export function takeContent(element: HTMLElement): HTMLElement {
  const content = element.ownerDocument.createElement("div");
  content.append(...element.childNodes);
  const observer = new MutationObserver(() => {
    if (element.hasChildNodes()) {
      content.append(...element.childNodes);
    }
  });
  observer.observe(element, { childList: true });
  moved.set(element, { content, observer });
  return content;
}

/**
 * Takes the children of an element back. Without {@link takeContent} before, nothing happens.
 *
 * @param element - The element.
 */
export function returnContent(element: HTMLElement): void {
  const { content, observer } = moved.get(element) ?? {};
  moved.delete(element);
  observer?.disconnect();
  if (content) {
    // Before what was added just now, and is not in the content yet.
    element.prepend(...content.childNodes);
  }
}
