import { LeafletElement } from "./leaflet-element.js";

/**
 * The base class of elements whose children are shown somewhere else on the
 * map: {@link DivOverlayElement}, for popups and tooltips, and
 * {@link CustomControlElement}.
 *
 * The children move there while the element has its Leaflet object, so changes
 * to them show, and come back when it is removed. To replace the content, use
 * {@link replaceChildren}, {@link textContent}, {@link innerHTML} or
 * {@link innerText}, and `append` to add to it. {@link removeChild},
 * {@link insertBefore} and {@link replaceChild} change single children, as
 * React does. Members that look for children, such as `firstChild`, `children`
 * and `querySelector`, do not find the content while it is on the map.
 *
 * @typeParam T - The Leaflet object the element manages.
 */
export abstract class ContentElement<T extends object> extends LeafletElement<T> {
  #content: HTMLDivElement | undefined;
  readonly #childObserver = new MutationObserver(() => {
    if (this.#content && this.hasChildNodes()) {
      this.#content.append(...this.childNodes);
    }
  });

  /**
   * Replaces the content, also while it is on the map.
   *
   * @param nodes - The new content: nodes, or strings for text.
   */
  override replaceChildren(...nodes: (Node | string)[]): void {
    if (this.#content) {
      this.#dropAdded();
      this.#content.replaceChildren(...nodes);
    } else {
      super.replaceChildren(...nodes);
    }
  }

  /**
   * Removes a child, also while it is on the map.
   *
   * @param child - The child to remove.
   * @returns The child.
   */
  override removeChild<C extends Node>(child: C): C {
    const content = this.#contentWith(child);
    return content ? content.removeChild(child) : super.removeChild(child);
  }

  /**
   * Puts a node before a child, also while that is on the map.
   *
   * @param node - The node to add.
   * @param child - The child after it, or `null` to add the node at the end.
   * @returns The node.
   */
  override insertBefore<C extends Node>(node: C, child: Node | null): C {
    const content = this.#contentWith(child);
    return content ? content.insertBefore(node, child) : super.insertBefore(node, child);
  }

  /**
   * Replaces a child, also while it is on the map.
   *
   * @param node - The new child.
   * @param child - The child to replace.
   * @returns The replaced child.
   */
  override replaceChild<C extends Node>(node: Node, child: C): C {
    const content = this.#contentWith(child);
    return content ? content.replaceChild(node, child) : super.replaceChild(node, child);
  }

  /** The text of the content, also while it is on the map. Setting it replaces the content. */
  override get textContent(): string {
    return (this.#content?.textContent ?? "") + super.textContent;
  }

  override set textContent(text: string | null) {
    if (this.#content) {
      this.#dropAdded();
      this.#content.textContent = text;
    } else {
      super.textContent = text;
    }
  }

  /** The HTML of the content, also while it is on the map. Setting it replaces the content. */
  override get innerHTML(): string {
    return (this.#content?.innerHTML ?? "") + super.innerHTML;
  }

  override set innerHTML(html: string) {
    if (this.#content) {
      this.#dropAdded();
      this.#content.innerHTML = html;
    } else {
      super.innerHTML = html;
    }
  }

  /**
   * The text of the content as it is shown, also while it is on the map.
   * Setting it replaces the content, with a `<br>` for each line break.
   */
  override get innerText(): string {
    return (this.#content?.innerText ?? "") + super.innerText;
  }

  override set innerText(text: string) {
    if (this.#content) {
      this.#dropAdded();
      this.#content.innerText = text;
    } else {
      super.innerText = text;
    }
  }

  /** Starts watching for new children, and creates the object. Called by the browser. */
  override connectedCallback(): void {
    this.#childObserver.observe(this, { childList: true });
    super.connectedCallback();
  }

  /** Stops watching for new children, and removes the object. Called by the browser. */
  override disconnectedCallback(): void {
    this.#childObserver.disconnect();
    super.disconnectedCallback();
  }

  /**
   * Moves the children into a new element, to which all changes of them go
   * until {@link returnContent}.
   *
   * @returns The element, which is for Leaflet to show.
   */
  protected takeContent(): HTMLElement {
    const content = document.createElement("div");
    content.append(...this.childNodes);
    this.#content = content;
    return content;
  }

  /** Takes the children back. */
  protected returnContent(): void {
    if (this.#content) {
      // Before what was added just now, and is not in the content yet.
      this.prepend(...this.#content.childNodes);
    }
    this.#content = undefined;
  }

  /** Where the content is, if a node is a child of it. */
  #contentWith(child: Node | null): HTMLDivElement | undefined {
    return child?.parentNode === this.#content ? this.#content : undefined;
  }

  /** Removes children that were added just now, and are not in the content yet. */
  #dropAdded(): void {
    super.replaceChildren();
  }
}
