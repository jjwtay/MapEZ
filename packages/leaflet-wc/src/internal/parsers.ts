import {
  EPSG3395,
  EPSG3857,
  EPSG4326,
  Point,
  SimpleCRS,
  type CRS,
  type NestedCoords,
} from "leaflet";
import {
  isFiniteNumber,
  isLatLngTuple,
  type LatLngTuple,
  parseBoolean,
  parseJson,
  parseNumber,
  parseNumbers,
  type Parser,
} from "@mapez/element-core";

/** `"center"` for options that accept it, otherwise a boolean. */
export const parseBooleanOrCenter: Parser<boolean | "center"> = (text) =>
  text.trim().toLowerCase() === "center" ? "center" : parseBoolean(text);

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

/** A JSON array of numbers, or a string such as `"5, 10"`. */
export const parseDashArray: Parser<string | number[]> = (text) => {
  const json = text.trim().startsWith("[") ? parseJson(text) : undefined;
  return Array.isArray(json) && json.every(isFiniteNumber) ? json : text;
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
