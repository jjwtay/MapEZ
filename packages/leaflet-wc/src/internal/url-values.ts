/** What Leaflet takes for a placeholder. */
const PLACEHOLDER = /\{ *([\w -]+?) *\}/g;

/** The placeholders that Leaflet has a value for with each tile. */
const OF_TILES: ReadonlySet<string> = new Set(["x", "y", "-y", "z", "s", "r"]);

/** Puts values into an address, by the names of its placeholders. Those without a value stay. */
export const fillIn = (url: string, values: Readonly<Record<string, unknown>> = {}): string =>
  url.replaceAll(PLACEHOLDER, (placeholder, name: string) => String(values[name] ?? placeholder));

/**
 * The name of the first placeholder that Leaflet has no value for, which makes
 * it throw an error. It also takes the options of the layer.
 */
export const missingIn = (url: string, options: object): string | undefined =>
  [...url.matchAll(PLACEHOLDER)]
    .map(([, name = ""]) => name)
    .find((name) => !OF_TILES.has(name) && Reflect.get(options, name) === undefined);
