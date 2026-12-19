import { optionForAttribute, optionsOf, type OptionAccessors } from "../internal/options.js";
import { SYNC, type Syncable } from "../internal/protocol.js";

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
 */
export abstract class LeafletElement<T extends object>
  extends HTMLElement
  implements OptionAccessors, Syncable
{
  /**
   * The attributes the element reacts to: one per option.
   *
   * @returns The attribute names.
   */
  static get observedAttributes(): string[] {
    return [...optionsOf(this).values()].flatMap(({ attribute }) => (attribute ? [attribute] : []));
  }

  readonly #values = new Map<string, unknown>();
  #leaflet: T | undefined;
  #connected = false;
  #rebuildQueued = false;

  /** The Leaflet object, while the element is in the document and can create it. */
  get leaflet(): T | undefined {
    return this.#leaflet;
  }

  /** Creates the Leaflet object. Called by the browser when the element is added to a document. */
  connectedCallback(): void {
    this.#upgradeProperties();
    this.#connected = true;
    this[SYNC]();
  }

  /** Removes the Leaflet object. Called by the browser when the element leaves the document. */
  disconnectedCallback(): void {
    this.#connected = false;
    this.teardown();
  }

  /**
   * Applies an attribute change to the matching option. Called by the browser.
   *
   * @param name - The attribute's name.
   * @param _oldValue - The previous value.
   * @param value - The new value, or `null` when the attribute was removed.
   */
  attributeChangedCallback(name: string, _oldValue: string | null, value: string | null): void {
    const resolved = optionForAttribute(this.constructor, name);
    if (!resolved) {
      return;
    }
    if (value === null) {
      this.setOption(resolved.property, undefined);
      return;
    }
    const parsed = resolved.spec.parse?.(value);
    if (parsed === undefined) {
      console.warn(`<${this.localName}>: ignoring invalid ${name}="${value}"`);
    }
    this.setOption(resolved.property, parsed);
  }

  /**
   * Reads an option: live from the Leaflet object when the option supports
   * it, otherwise the value last set.
   *
   * @param property - The option's property name.
   * @returns The option's value, or `undefined` when unset.
   * @internal
   */
  getOption(property: string): unknown {
    const read = optionsOf(this.constructor).get(property)?.spec.read;
    const live = this.#leaflet && read ? read(this.#leaflet) : undefined;
    return live ?? this.#values.get(property);
  }

  /**
   * Sets an option and applies it to the Leaflet object.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore Leaflet's default.
   * @internal
   */
  setOption(property: string, value: unknown): void {
    this.storeOption(property, value);
    const leaflet = this.#leaflet;
    if (!leaflet) {
      this[SYNC]();
      return;
    }
    const update = optionsOf(this.constructor).get(property)?.spec.update;
    if (value !== undefined && update) {
      update(leaflet, value);
    } else {
      this.#queueRebuild();
    }
  }

  /**
   * Records an option's value without applying it.
   *
   * @param property - The option's property name.
   * @param value - The value, or `undefined` to unset it.
   */
  protected storeOption(property: string, value: unknown): void {
    if (value === undefined) {
      this.#values.delete(property);
    } else {
      this.#values.set(property, value);
    }
  }

  /**
   * The options to pass to Leaflet: every option that is set and is a Leaflet
   * option rather than, say, a constructor argument.
   *
   * @typeParam O - The Leaflet options type.
   * @returns The options, keyed by Leaflet option name.
   */
  protected leafletOptions<O extends object>(): Partial<O> {
    const options: Record<string, unknown> = {};
    for (const { property, option } of optionsOf(this.constructor).values()) {
      const value = this.#values.get(property);
      if (option !== false && value !== undefined) {
        options[option] = value;
      }
    }
    // Each option's spec is typed against the element's declared property,
    // which is typed from Leaflet's options, so the record matches `O`.
    return options as Partial<O>;
  }

  /**
   * Brings the Leaflet object up to date: creates it if the element can,
   * replaces it if it no longer fits where the element is, or removes it.
   *
   * @internal
   */
  [SYNC](): void {
    if (!this.#connected) {
      return;
    }
    if (this.#leaflet && !this.isCurrent(this.#leaflet)) {
      this.teardown();
    }
    if (!this.#leaflet) {
      const leaflet = this.attach();
      if (leaflet) {
        this.#leaflet = leaflet;
        this.dispatchEvent(new CustomEvent("leaflet-ready", { detail: leaflet }));
      }
    }
    this.afterSync();
  }

  /**
   * Creates the Leaflet object and adds it to the map.
   *
   * @returns The new object, or `undefined` when the element cannot create it
   * yet, such as a layer that is not in a map or has no URL.
   */
  protected abstract attach(): T | undefined;

  /**
   * Removes the Leaflet object from the map.
   *
   * @param leaflet - The object to remove.
   */
  protected abstract detach(leaflet: T): void;

  /**
   * Whether the Leaflet object still fits where the element is, such as a
   * layer still being in the same map and pane.
   *
   * @param _leaflet - The current Leaflet object.
   * @returns `true` to keep it, `false` to replace it.
   */
  protected isCurrent(_leaflet: T): boolean {
    return true;
  }

  /** Runs after every sync, such as to sync child elements. */
  protected afterSync(): void {}

  /**
   * Removes and forgets the Leaflet object. Options read live from it, such
   * as a map's view or a dragged marker's position, keep their current
   * values for the next Leaflet object.
   */
  protected teardown(): void {
    const leaflet = this.#leaflet;
    if (!leaflet) {
      return;
    }
    for (const { property, spec } of optionsOf(this.constructor).values()) {
      const live = spec.read?.(leaflet);
      if (live !== undefined) {
        this.storeOption(property, live);
      }
    }
    this.#leaflet = undefined;
    this.detach(leaflet);
  }

  /** Replaces the Leaflet object to apply options Leaflet only reads at creation. */
  protected rebuild(): void {
    this.teardown();
    this[SYNC]();
  }

  #queueRebuild(): void {
    if (this.#rebuildQueued) {
      return;
    }
    this.#rebuildQueued = true;
    queueMicrotask(() => {
      this.#rebuildQueued = false;
      if (this.#connected) {
        this.rebuild();
      }
    });
  }

  /** Re-applies properties set on the element before its class was defined. */
  #upgradeProperties(): void {
    for (const property of optionsOf(this.constructor).keys()) {
      if (Object.hasOwn(this, property)) {
        const value: unknown = Reflect.get(this, property);
        Reflect.deleteProperty(this, property);
        Reflect.set(this, property, value);
      }
    }
  }
}
