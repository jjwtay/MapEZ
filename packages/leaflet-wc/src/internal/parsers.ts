import {
  EPSG3395,
  EPSG3857,
  EPSG4326,
  Point,
  SimpleCRS,
  type CRS,
  type LatLngBoundsLiteral,
  type LatLngTuple,
  type NestedCoords,
} from "leaflet";

/**
 * Converts an attribute's text to an option value. Returns `undefined` when
 * the text is not valid for the option.
 */
export type Parser<V> = (text: string) => V | undefined;

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Parses a list of numbers, written as JSON (`[1, 2]`) or comma-separated (`1, 2`). */
function parseNumbers(text: string): number[] | undefined {
  const trimmed = text.trim();
  const json = trimmed.startsWith("[") ? parseJson(trimmed) : undefined;
  const items: unknown[] = Array.isArray(json)
    ? json
    : trimmed.split(",").map((part) => (part.trim() === "" ? Number.NaN : Number(part)));
  return items.every(isFiniteNumber) ? items : undefined;
}

export const parseString: Parser<string> = (text) => text;

export const parseNumber: Parser<number> = (text) => {
  const value = text.trim() === "" ? Number.NaN : Number(text);
  return Number.isFinite(value) ? value : undefined;
};

/** `"false"` is `false`; anything else, including an empty attribute, is `true`. */
export const parseBoolean: Parser<boolean> = (text) => text.trim().toLowerCase() !== "false";

/** `"center"` for options that accept it, otherwise a boolean. */
export const parseBooleanOrCenter: Parser<boolean | "center"> = (text) =>
  text.trim().toLowerCase() === "center" ? "center" : parseBoolean(text);

/** Parses one of the given strings. */
export const parseEnum =
  <const T extends string>(...values: readonly T[]): Parser<T> =>
  (text) =>
    values.find((value) => value === text.trim());

/** `"lat, lng"`, `"lat, lng, alt"` or the same as a JSON array. */
export const parseLatLng: Parser<LatLngTuple> = (text) => {
  const numbers = parseNumbers(text);
  if (numbers?.length === 2 || numbers?.length === 3) {
    const [lat = Number.NaN, lng = Number.NaN, alt] = numbers;
    return alt === undefined ? [lat, lng] : [lat, lng, alt];
  }
  return undefined;
};

const isLatLngTuple = (value: unknown): value is LatLngTuple =>
  Array.isArray(value) && (value.length === 2 || value.length === 3) && value.every(isFiniteNumber);

/** `"south, west, north, east"` or JSON `[[south, west], [north, east]]`. */
export const parseLatLngBounds: Parser<LatLngBoundsLiteral> = (text) => {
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

const isLatLngTupleList = (value: unknown): value is LatLngTuple[] =>
  Array.isArray(value) && value.every(isLatLngTuple);

const isLatLngTupleLists = (value: unknown): value is LatLngTuple[][] =>
  Array.isArray(value) && value.every(isLatLngTupleList);

const isLatLngTupleListsOfLists = (value: unknown): value is LatLngTuple[][][] =>
  Array.isArray(value) && value.every(isLatLngTupleLists);

/** JSON `[[lat, lng], ...]`, nested once or twice for multi-part shapes. */
export const parseLatLngs: Parser<NestedCoords<LatLngTuple>> = (text) => {
  const json = parseJson(text);
  return isLatLngTupleList(json) || isLatLngTupleLists(json) || isLatLngTupleListsOfLists(json)
    ? json
    : undefined;
};

/** `"x, y"` or a JSON array. */
export const parsePoint: Parser<Point> = (text) => {
  const numbers = parseNumbers(text);
  if (numbers?.length === 2) {
    const [x = 0, y = 0] = numbers;
    return new Point(x, y);
  }
  return undefined;
};

/** A single number, or `"x, y"` for a non-square size. */
export const parseNumberOrPoint: Parser<number | Point> = (text) =>
  parseNumber(text) ?? parsePoint(text);

/** A JSON array of strings, or a single string. */
export const parseStringOrStrings: Parser<string | string[]> = (text) => {
  const json = text.trim().startsWith("[") ? parseJson(text) : undefined;
  return Array.isArray(json) && json.every((item) => typeof item === "string") ? json : text;
};

/** `"false"` for `false`, otherwise the string. */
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

/** A JSON array of numbers, or a string such as `"5, 10"`. */
export const parseDashArray: Parser<string | number[]> = (text) => {
  const json = text.trim().startsWith("[") ? parseJson(text) : undefined;
  return Array.isArray(json) && json.every(isFiniteNumber) ? json : text;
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

const CRS_BY_NAME: Readonly<Record<string, typeof CRS>> = {
  epsg3857: EPSG3857,
  epsg900913: EPSG3857,
  epsg4326: EPSG4326,
  epsg3395: EPSG3395,
  simple: SimpleCRS,
};

/** `"EPSG3857"`, `"EPSG:4326"`, `"EPSG3395"` or `"Simple"`, ignoring case. */
export const parseCrs: Parser<typeof CRS> = (text) =>
  CRS_BY_NAME[text.trim().toLowerCase().replace(":", "")];
