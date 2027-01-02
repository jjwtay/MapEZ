import { defineContent, returnContent, takeContent } from "@mapez/element-core";
import { LeafletElement } from "./leaflet-element.js";

/**
 * The base class of elements whose children are shown somewhere else on the
 * map: {@link DivOverlayElement}, for popups and tooltips, and
 * {@link CustomControlElement}.
 *
 * The children move there while the element has its Leaflet object, so changes
 * to them show, and come back when it is removed. To replace the content, use
 * `replaceChildren`, `textContent`, `innerHTML` or `innerText`, and `append` to
 * add to it. `removeChild`, `insertBefore` and `replaceChild` change single
 * children, as React does. Members that look for children, such as
 * `firstChild`, `children` and `querySelector`, do not find the content while
 * it is on the map.
 *
 * @typeParam T - The Leaflet object the element manages.
 */
export abstract class ContentElement<T extends object> extends LeafletElement<T> {
  static {
    defineContent(this);
  }

  /**
   * Moves the children into a new element, to which all changes of them go
   * until {@link returnContent}.
   *
   * @returns The element, which is for Leaflet to show.
   */
  protected takeContent(): HTMLElement {
    return takeContent(this);
  }

  /** Takes the children back. */
  protected returnContent(): void {
    returnContent(this);
  }
}
