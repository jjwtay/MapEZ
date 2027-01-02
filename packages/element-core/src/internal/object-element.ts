import { ListenerRegistry } from "./listeners.js";
import { optionForAttribute, optionsOf, type OptionAccessors } from "./options.js";
import { copyOf, isSame } from "./same-value.js";
import { SYNC, type Syncable } from "./sync.js";

declare const EVENTS: unique symbol;

/** An element with events of its own. Only the types have this, and there is nothing at run time. */
interface HasEvents<Own> {
  readonly [EVENTS]?: Own;
}

/**
 * The events of an element by name: its own, and those of the browser. For one of several elements,
 * they are those that all of them have, each with the types of all.
 *
 * @typeParam E - The element's class, or several.
 */
export type EventsOf<E> =
  E extends HasEvents<infer Own> ? Own & Omit<HTMLElementEventMap, keyof Own> : never;

/**
 * The base class of an element that owns one object of a library, such as a map
 * or a layer, while it is in the document.
 *
 * Each option that {@link defineOptions} gives the class is a property, and most
 * are an attribute too, in kebab-case, such as `max-zoom`. Attributes are parsed
 * from text; properties take any value that the library accepts. Changing either
 * updates the object in place when the option can do that. Otherwise the element
 * replaces its object, once per task however many options changed. Removing an
 * attribute or setting a property to `undefined` restores the default.
 *
 * Inside of a parent element, a child cannot have its object before the parent
 * has. So a parent calls {@link syncChildren} in {@link ObjectElement.afterSync}.
 *
 * @typeParam T - The object that the element manages.
 * @typeParam Events - The events that the element has of its own, or that have
 * more than the browser's, by name.
 */
export abstract class ObjectElement<T extends object, Events extends object = Record<never, never>>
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

  /**
   * The events, for {@link EventsOf}.
   *
   * @internal
   */
  declare readonly [EVENTS]?: Events;

  readonly #values = new Map<string, unknown>();
  /** What was in the values when they were set, for options where the same value again is nothing. */
  readonly #copies = new Map<string, unknown>();
  readonly #listeners = new ListenerRegistry();
  #object: T | undefined;
  #connected = false;
  #rebuildQueued = false;

  /** The object, while the element is in the document and can create it. */
  protected get object(): T | undefined {
    return this.#object;
  }

  /**
   * Listens to an event, such as a `click`.
   *
   * @param type - The event's name.
   * @param listener - What to call with the event.
   * @param options - The options of `EventTarget.addEventListener`.
   */
  override addEventListener<E extends HTMLElement, K extends keyof EventsOf<E> & string>(
    this: E,
    type: K,
    listener: (this: HTMLElement, event: EventsOf<E>[K]) => unknown,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void;
  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (!listener) {
      return;
    }
    const forget = this.#listeners.add(type, listener, options);
    if (forget && typeof options === "object" && options.once) {
      super.addEventListener(type, forget, options);
    }
    super.addEventListener(type, listener, options);
  }

  /**
   * Stops listening to an event.
   *
   * @param type - The event's name.
   * @param listener - The listener to remove.
   * @param options - The options of `EventTarget.removeEventListener`.
   */
  override removeEventListener<E extends HTMLElement, K extends keyof EventsOf<E> & string>(
    this: E,
    type: K,
    listener: (this: HTMLElement, event: EventsOf<E>[K]) => unknown,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void;
  override removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void {
    if (!listener) {
      return;
    }
    this.#listeners.remove(type, listener, options);
    super.removeEventListener(type, listener, options);
  }

  /**
   * Says whether somebody listens to an event of the element, with
   * `addEventListener` or with a property such as `onclick`.
   *
   * @param type - The event's name.
   * @returns Whether somebody does.
   */
  protected hasListener(type: string): boolean {
    return this.#listeners.has(type) || typeof Reflect.get(this, `on${type}`) === "function";
  }

  /** Creates the object. Called by the browser when the element is added to a document. */
  connectedCallback(): void {
    this.#upgradeProperties();
    this.#connected = true;
    this[SYNC]();
  }

  /** Removes the object. Called by the browser when the element leaves the document. */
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
   * Reads an option: live from the object when the option supports
   * it, otherwise the value last set.
   *
   * @param property - The option's property name.
   * @returns The option's value, or `undefined` when unset.
   * @internal
   */
  getOption(property: string): unknown {
    const read = optionsOf(this.constructor).get(property)?.spec.read;
    const live = this.#object && read ? read(this.#object) : undefined;
    return live ?? this.#values.get(property);
  }

  /**
   * Sets an option and applies it to the object. The value that it has already
   * does not replace the object.
   *
   * @param property - The option's property name.
   * @param value - The new value, or `undefined` to restore the library's default.
   * @internal
   */
  setOption(property: string, value: unknown): void {
    const spec = optionsOf(this.constructor).get(property)?.spec;
    const isThere = this.#has(property, value);
    this.storeOption(property, value);
    const object = this.#object;
    if (!object) {
      this[SYNC]();
      return;
    }
    if (isThere && spec?.onlyChanges) {
      return;
    }
    if (value !== undefined && spec?.update) {
      spec.update(object, value);
    } else if (value === undefined && spec?.reset) {
      spec.reset(object);
    } else if (!isThere) {
      this.rebuildLater();
    }
  }

  /** Whether an option has a value already. That is not known of all options with an `update`. */
  #has(property: string, value: unknown): boolean {
    return value === undefined
      ? !this.#values.has(property)
      : this.#copies.has(property) && isSame(this.#copies.get(property), value);
  }

  /**
   * Records an option's value without applying it.
   *
   * @param property - The option's property name.
   * @param value - The value, or `undefined` to unset it.
   */
  protected storeOption(property: string, value: unknown): void {
    this.#copies.delete(property);
    if (value === undefined) {
      this.#values.delete(property);
      return;
    }
    this.#values.set(property, value);
    const spec = optionsOf(this.constructor).get(property)?.spec;
    if (spec?.onlyChanges || !spec?.update) {
      this.#copies.set(property, copyOf(value));
    }
  }

  /**
   * The options to pass to the library: every option that is set and is one of
   * the library's rather than, say, a constructor argument.
   *
   * @typeParam O - The library's type of the options.
   * @returns The options, keyed by their name in the library.
   */
  protected objectOptions<O extends object>(): Partial<O> {
    const options: Record<string, unknown> = {};
    for (const { property, option } of optionsOf(this.constructor).values()) {
      const value = this.#values.get(property);
      if (option !== false && value !== undefined) {
        options[option] = value;
      }
    }
    // Each option's spec is typed against the element's declared property,
    // which is typed from the library's options, so the record matches `O`.
    return options as Partial<O>;
  }

  /**
   * Brings the object up to date: creates it if the element can,
   * replaces it if it no longer fits where the element is, or removes it.
   *
   * @internal
   */
  [SYNC](): void {
    if (!this.#connected) {
      return;
    }
    if (this.#object && !this.isCurrent(this.#object)) {
      this.teardown();
    }
    if (!this.#object) {
      const object = this.attach();
      if (object) {
        this.#object = object;
        this.announce(object);
      }
    }
    this.afterSync();
  }

  /**
   * Creates the object, and adds it to where it belongs, such as a map.
   *
   * @returns The new object, or `undefined` when the element cannot create it
   * yet, such as a layer that is not in a map or has no URL.
   */
  protected abstract attach(): T | undefined;

  /**
   * Tells of a new object, such as with an event.
   *
   * @param object - The object.
   */
  protected abstract announce(object: T): void;

  /**
   * Removes the object from where it is, such as a map.
   *
   * @param object - The object to remove.
   */
  protected abstract detach(object: T): void;

  /**
   * Whether the object still fits where the element is, such as a
   * layer still being in the same map and pane.
   *
   * @param _object - The current object.
   * @returns `true` to keep it, `false` to replace it.
   */
  protected isCurrent(_object: T): boolean {
    return true;
  }

  /** Runs after every sync, such as to sync child elements. */
  protected afterSync(): void {}

  /**
   * Removes and forgets the object. Options read live from it, such as a map's
   * view or a dragged marker's position, keep their current values for the next
   * object.
   */
  protected teardown(): void {
    const object = this.#object;
    if (!object) {
      return;
    }
    for (const { property, spec } of optionsOf(this.constructor).values()) {
      const live = spec.read?.(object);
      if (live !== undefined) {
        this.storeOption(property, live);
      }
    }
    this.#object = undefined;
    this.detach(object);
  }

  /** Replaces the object to apply options that the library only reads at creation. */
  protected rebuild(): void {
    this.teardown();
    this[SYNC]();
  }

  /** Replaces the object after the running code, once for however many changes there are. */
  protected rebuildLater(): void {
    if (this.#rebuildQueued) {
      return;
    }
    this.#rebuildQueued = true;
    queueMicrotask(() => {
      this.#rebuildQueued = false;
      this.rebuild();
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
