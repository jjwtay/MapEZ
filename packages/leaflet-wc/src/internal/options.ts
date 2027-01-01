import type { Parser } from "./parsers.js";

/**
 * Describes one option of an element: how its attribute is parsed and how a
 * change reaches the Leaflet object.
 *
 * @typeParam L - The Leaflet object the element manages.
 * @typeParam V - The option's value.
 */
export interface OptionSpec<L, V> {
  /** Parses the attribute. Omit for options that can only be set as a property. */
  readonly parse?: Parser<V>;
  /** The attribute name. Defaults to the property name in kebab-case. */
  readonly attribute?: string;
  /**
   * The key of the Leaflet option. Defaults to the property name. `false` for
   * values passed to Leaflet some other way, such as constructor arguments.
   */
  readonly option?: string | false;
  /**
   * Applies a new value to the existing Leaflet object. Without it, a change
   * rebuilds the Leaflet object. Never called with `undefined`: unsetting an
   * option always rebuilds, so Leaflet's default applies.
   */
  update?(leaflet: L, value: V): void;
  /** Reads the current value from the Leaflet object, such as a map's live centre. */
  read?(leaflet: L): V | undefined;
}

/** The option specs of an element type, keyed by property name. */
export type OptionSpecs<E, L> = {
  readonly [K in keyof E]?: OptionSpec<L, Exclude<E[K], undefined>>;
};

/** A spec with its property and attribute names resolved. */
export interface ResolvedOption {
  readonly property: string;
  readonly attribute: string | undefined;
  readonly option: string | false;
  readonly spec: OptionSpec<unknown, unknown>;
}

/** The `update` of options that are read when they are needed. */
export const keepLayer = (): void => {};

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
  getOption(property: string): unknown;
  setOption(property: string, value: unknown): void;
}

/**
 * Registers the options an element class adds to those it inherits, and
 * defines a property for each that reads and writes the option.
 *
 * @param constructor - The element class.
 * @param specs - The class's own options, keyed by property name.
 */
export function defineOptions<E extends OptionAccessors, L>(
  constructor: abstract new (...args: never[]) => E,
  specs: OptionSpecs<E, L>,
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
