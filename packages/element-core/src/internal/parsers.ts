/**
 * Converts an attribute's text to an option value. Returns `undefined` when
 * the text is not valid for the option.
 *
 * @typeParam V - The option's value.
 */
export type Parser<V> = (text: string) => V | undefined;

/**
 * Says whether something is a number that is not infinite.
 *
 * @param value - What to look at.
 * @returns Whether it is.
 */
export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Parses JSON.
 *
 * @param text - The text.
 * @returns What is in it, or `undefined` when it is no JSON.
 */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Parses a list of numbers, written as JSON (`[1, 2]`) or comma-separated (`1, 2`).
 *
 * @param text - The text.
 * @returns The numbers, or `undefined` when one of them is none.
 */
export function parseNumbers(text: string): number[] | undefined {
  const trimmed = text.trim();
  const json = trimmed.startsWith("[") ? parseJson(trimmed) : undefined;
  const items: unknown[] = Array.isArray(json)
    ? json
    : trimmed.split(",").map((part) => (part.trim() === "" ? Number.NaN : Number(part)));
  return items.every(isFiniteNumber) ? items : undefined;
}

/** Takes the text as it is. */
export const parseString: Parser<string> = (text) => text;

/**
 * The names in a list that is separated by commas.
 *
 * @param list - The list, such as `"roads, rivers"`.
 * @returns The names, or `undefined` without a list. An empty list has no names.
 */
export const namesIn = (list: string | undefined): readonly string[] | undefined =>
  list
    ?.split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");

/** A number, which is not infinite. */
export const parseNumber: Parser<number> = (text) => {
  const value = text.trim() === "" ? Number.NaN : Number(text);
  return Number.isFinite(value) ? value : undefined;
};

/** `"false"` is `false`; anything else, including an empty attribute, is `true`. */
export const parseBoolean: Parser<boolean> = (text) => text.trim().toLowerCase() !== "false";

/**
 * Makes a parser for one of the given strings.
 *
 * @typeParam T - The strings.
 * @param values - The strings.
 * @returns The parser.
 */
export const parseEnum =
  <const T extends string>(...values: readonly T[]): Parser<T> =>
  (text) =>
    values.find((value) => value === text.trim());

/** A place, as `[lat, lng]` or `[lat, lng, alt]`. */
export type LatLngTuple = [lat: number, lng: number, alt?: number];

/** `"lat, lng"`, `"lat, lng, alt"` or the same as a JSON array. */
export const parseLatLng: Parser<LatLngTuple> = (text) => {
  const numbers = parseNumbers(text);
  if (numbers?.length === 2 || numbers?.length === 3) {
    const [lat = Number.NaN, lng = Number.NaN, alt] = numbers;
    return alt === undefined ? [lat, lng] : [lat, lng, alt];
  }
  return undefined;
};

/**
 * Says whether something is a place, as `[lat, lng]` or `[lat, lng, alt]`.
 *
 * @param value - What to look at.
 * @returns Whether it is.
 */
export const isLatLngTuple = (value: unknown): value is LatLngTuple =>
  Array.isArray(value) && (value.length === 2 || value.length === 3) && value.every(isFiniteNumber);

/** `"south, west, north, east"`, or a JSON array of two or more places, such as `[[south, west], [north, east]]`. */
export const parseLatLngBounds: Parser<LatLngTuple[]> = (text) => {
  const json = parseJson(text);
  if (Array.isArray(json) && json.length >= 2 && json.every(isLatLngTuple)) {
    return json;
  }
  const numbers = parseNumbers(text);
  if (numbers?.length === 4) {
    const [south = 0, west = 0, north = 0, east = 0] = numbers;
    return [
      [south, west],
      [north, east],
    ];
  }
  return undefined;
};

/** A JSON array of strings, or a single string. */
export const parseStringOrStrings: Parser<string | string[]> = (text) => {
  const json = text.trim().startsWith("[") ? parseJson(text) : undefined;
  return Array.isArray(json) && json.every((item) => typeof item === "string") ? json : text;
};

/**
 * Makes a parser that gives `false` for `"false"`.
 *
 * @typeParam T - What the other parser gives.
 * @param parse - The parser of all other texts.
 * @returns The parser.
 */
export const parseStringOrFalse =
  <T extends string>(parse: Parser<T>): Parser<T | false> =>
  (text) =>
    text.trim().toLowerCase() === "false" ? false : parse(text);

/** `"true"`/empty for `true`, `"false"` for `false`, otherwise the string. */
export const parseBooleanOrString: Parser<boolean | string> = (text) => {
  const lower = text.trim().toLowerCase();
  if (lower === "" || lower === "true") {
    return true;
  }
  return lower === "false" ? false : text;
};

/** A JSON object of string, number or boolean values. */
export const parseRecord: Parser<Record<string, string | number | boolean>> = (text) => {
  const json = parseJson(text);
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    return undefined;
  }
  const entries = Object.entries(json);
  return entries.every(([, value]) => ["string", "number", "boolean"].includes(typeof value))
    ? Object.fromEntries(
        entries.filter(
          (entry): entry is [string, string | number | boolean] =>
            typeof entry[1] === "string" ||
            typeof entry[1] === "number" ||
            typeof entry[1] === "boolean",
        ),
      )
    : undefined;
};
