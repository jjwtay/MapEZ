import { ObjectElement } from "@mapez/element-core";

/**
 * The base class of every element in this package. It owns one object of
 * CesiumJS, available as {@link cesium} while the element is in the document.
 *
 * Each option is both an attribute (in kebab-case, such as `max-zoom`) and a
 * property (`maxZoom`). Changing either updates the object in place when
 * CesiumJS can do that. Otherwise the element replaces its object, once per
 * task however many options changed. Removing an attribute or setting a
 * property to `undefined` restores the default.
 *
 * Whenever the element creates an object it dispatches a `cesium-ready`
 * `CustomEvent` whose `detail` is the new object.
 *
 * @typeParam T - The object of CesiumJS that the element manages.
 */
export abstract class CesiumElement<T extends object> extends ObjectElement<T> {
  /** The object of CesiumJS, while the element is in the document and can create it. */
  get cesium(): T | undefined {
    return this.object;
  }

  /**
   * Dispatches `cesium-ready`.
   *
   * @param cesium - The new object.
   */
  protected override announce(cesium: T): void {
    this.dispatchEvent(new CustomEvent("cesium-ready", { detail: cesium }));
  }
}
