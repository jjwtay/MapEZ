import { ObjectElement } from "@mapez/element-core";

/**
 * The events that every element of this package has of its own.
 *
 * @typeParam T - The Leaflet object that the element manages.
 */
export interface LeafletElementEventMap<T extends object> {
  /** There is a new Leaflet object, as `detail`. */
  readonly "leaflet-ready": CustomEvent<T>;
}

/**
 * The base class of every element in this package, mirroring Leaflet's
 * `Evented`. It owns one Leaflet object, available as {@link leaflet} while
 * the element is in the document.
 *
 * Each Leaflet option is both an attribute (in kebab-case, such as
 * `max-zoom`) and a property (`maxZoom`). Attributes are parsed from text;
 * properties take any value Leaflet accepts. Changing either updates the
 * Leaflet object in place when Leaflet has a method for it, such as
 * `setOpacity`. Otherwise the element replaces its Leaflet object, once per
 * task however many options changed. Removing an attribute or setting a
 * property to `undefined` restores Leaflet's default.
 *
 * Whenever the element creates a Leaflet object it dispatches a
 * `leaflet-ready` `CustomEvent` whose `detail` is the new object; listen for
 * it to attach Leaflet event handlers.
 *
 * @typeParam T - The Leaflet object the element manages.
 * @typeParam Events - The events that have more than the browser's.
 */
export abstract class LeafletElement<
  T extends object,
  Events extends object = Record<never, never>,
> extends ObjectElement<T, Events & LeafletElementEventMap<T>> {
  /** The Leaflet object, while the element is in the document and can create it. */
  get leaflet(): T | undefined {
    return this.object;
  }

  /**
   * The options to pass to Leaflet: every option that is set and is a Leaflet
   * option rather than, say, a constructor argument.
   *
   * @typeParam O - The Leaflet options type.
   * @returns The options, keyed by Leaflet option name.
   */
  protected leafletOptions<O extends object>(): Partial<O> {
    return this.objectOptions<O>();
  }

  /**
   * Dispatches `leaflet-ready`.
   *
   * @param leaflet - The new Leaflet object.
   */
  protected override announce(leaflet: T): void {
    this.dispatchEvent(new CustomEvent("leaflet-ready", { detail: leaflet }));
  }
}
