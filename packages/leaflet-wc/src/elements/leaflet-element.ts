import { ObjectElement } from "@mapez/element-core";
import { tellAfter, whileMoving, whileReplacing } from "../internal/leaflet-events.js";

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
 * `leaflet-ready` `CustomEvent` whose `detail` is the new object. Maps and layers
 * have the events of Leaflet too, such as `moveend`, whose listeners stay when
 * the object is replaced. For others, listen to the new object.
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

  /** Removes the Leaflet object, or moves it with the element. Called by the browser. */
  override disconnectedCallback(): void {
    if (this.isConnected) {
      whileMoving();
    }
    super.disconnectedCallback();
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

  /** Removes the Leaflet object, and then dispatches the events of that. */
  protected override teardown(): void {
    tellAfter(() => super.teardown());
  }

  /** Replaces the Leaflet object. A popup or tooltip that stays open has no events of that. */
  protected override rebuild(): void {
    whileReplacing(() => super.rebuild());
  }
}
