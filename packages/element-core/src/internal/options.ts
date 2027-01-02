import type { Parser } from "./parsers.js";

/**
 * Describes one option of an element: how its attribute is parsed and how a
 * change reaches the object.
 *
 * @typeParam T - The object that the element manages.
 * @typeParam V - The option's value.
 */
export interface OptionSpec<T, V> {
  /** Parses the attribute. Omit for options that can only be set as a property. */
  readonly parse?: Parser<V>;
  /** The attribute name. Defaults to the property name in kebab-case. */
  readonly attribute?: string;
  /**
   * The key of the option in the library. Defaults to the property name. `false`
   * for values that it gets some other way, such as constructor arguments.
   */
  readonly option?: string | false;
  /**
   * Applies a new value to the existing object. Without it, a change replaces
   * the object.
   *
   * @param object - The object.
   * @param value - The value, which is never `undefined`.
   */
  update?(object: T, value: V): void;
  /**
   * Whether `update` is only for values that differ from the last one. Use it
   * where the same value again is work for a server, or an event in which a page
   * would set it once more. Without `update`, it is always so: the same value
   * does not replace the object.
   *
   * @defaultValue `false`
   */
  readonly onlyChanges?: boolean;
  /**
   * Restores the default in the existing object when the option is unset.
   * Without it, that replaces the object.
   *
   * @param object - The object.
   */
  reset?(object: T): void;
  /**
   * Reads the current value from the object, such as a map's live centre.
   *
   * @param object - The object.
   * @returns The value, or `undefined` for the one that was last set.
   */
  read?(object: T): V | undefined;
}

/**
 * The option specs of an element type, keyed by property name.
 *
 * @typeParam E - The element.
 * @typeParam T - The object that it manages.
 */
export type OptionSpecs<E, T> = {
  readonly [K in keyof E]?: OptionSpec<T, Exclude<E[K], undefined>>;
};

/** A spec with its property and attribute names resolved. */
export interface ResolvedOption {
  readonly property: string;
  readonly attribute: string | undefined;
  readonly option: string | false;
  readonly spec: OptionSpec<unknown, unknown>;
}

/** The `update` of options that are read when they are needed, so that the object can stay. */
export const keepObject = (): void => {};

const kebabCase = (name: string): string => name.replaceAll(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Own specs of each element class. */
const ownSpecs = new WeakMap<object, readonly ResolvedOption[]>();
/** Specs of each element class including inherited ones, built on first use. */
const allSpecs = new WeakMap<object, ReadonlyMap<string, ResolvedOption>>();

/**
 * Returns an element class's option specs, including those it inherits,
 * keyed by property name.
 */
export function optionsOf(constructor: object): ReadonlyMap<string, ResolvedOption> {
  const cached = allSpecs.get(constructor);
  if (cached) {
    return cached;
  }
  const chain: object[] = [];
  for (let c: object | null = constructor; c !== null; c = Object.getPrototypeOf(c)) {
    chain.unshift(c);
  }
  const merged = new Map<string, ResolvedOption>();
  for (const c of chain) {
    for (const resolved of ownSpecs.get(c) ?? []) {
      merged.set(resolved.property, resolved);
    }
  }
  allSpecs.set(constructor, merged);
  return merged;
}

/** Returns the option for an attribute name. */
export function optionForAttribute(
  constructor: object,
  attribute: string,
): ResolvedOption | undefined {
  for (const resolved of optionsOf(constructor).values()) {
    if (resolved.attribute === attribute) {
      return resolved;
    }
  }
  return undefined;
}

/** Accessors an element class gets for each of its options. */
export interface OptionAccessors {
  /**
   * Reads an option.
   *
   * @param property - The option's property name.
   * @returns Its value, or `undefined` when unset.
   */
  getOption(property: string): unknown;
  /**
   * Sets an option.
   *
   * @param property - The option's property name.
   * @param value - Its value, or `undefined` to unset it.
   */
  setOption(property: string, value: unknown): void;
}

/**
 * Registers the options an element class adds to those it inherits, and
 * defines a property for each that reads and writes the option.
 *
 * Call it in a `static` block of the class, where each option is a `declare`d
 * property.
 *
 * @typeParam E - The element.
 * @typeParam T - The object that it manages.
 * @param constructor - The element class.
 * @param specs - The class's own options, keyed by property name.
 *
 * @example
 * ```ts
 * class LampElement extends ObjectElement<Lamp> {
 *   declare color: string | undefined;
 *
 *   static {
 *     defineOptions<LampElement, Lamp>(this, {
 *       color: { parse: parseString, update: (lamp, color) => lamp.setColor(color) },
 *     });
 *   }
 * }
 * ```
 */
export function defineOptions<E extends OptionAccessors, T>(
  constructor: abstract new (...args: never[]) => E,
  specs: OptionSpecs<E, T>,
): void {
  const resolved: ResolvedOption[] = [];
  for (const [property, spec] of Object.entries<OptionSpec<unknown, unknown> | undefined>(specs)) {
    if (spec === undefined) {
      continue;
    }
    resolved.push({
      property,
      attribute: spec.parse ? (spec.attribute ?? kebabCase(property)) : undefined,
      option: spec.option ?? property,
      spec,
    });
    Object.defineProperty(constructor.prototype, property, {
      configurable: true,
      enumerable: true,
      get(this: OptionAccessors): unknown {
        return this.getOption(property);
      },
      set(this: OptionAccessors, value: unknown): void {
        this.setOption(property, value);
      },
    });
  }
  ownSpecs.set(constructor, resolved);
}
