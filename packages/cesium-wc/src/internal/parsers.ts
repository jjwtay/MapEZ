import { parseLatLngBounds, parseNumbers, type Parser } from "@mapez/element-core";
import { Color } from "cesium";
import type { Bounds } from "./rectangle.js";

/** Parses an area, as `"south, west, north, east"`. */
export const parseBounds: Parser<Bounds> = (text) => {
  const [southWest, northEast] = parseLatLngBounds(text) ?? [];
  return southWest && northEast && [southWest, northEast];
};

/** Parses a size or a place in an image, as `"x, y"`. */
export const parsePair: Parser<readonly [x: number, y: number]> = (text) => {
  const [x, y, ...more] = parseNumbers(text) ?? [];
  return x === undefined || y === undefined || more.length > 0 ? undefined : [x, y];
};

/** Takes a color of CSS as it is, if CesiumJS knows it. */
export const parseColor: Parser<string> = (text) => {
  // Not what its types say: there is none for another text.
  const color: Color | undefined = Color.fromCssColorString(text);
  return color && text;
};

/** Parses the name of a reference system, also as Leaflet has it, without the colon. */
export const parseCrsOf =
  <Crs>(parseKnown: Parser<Crs>): Parser<Crs> =>
  (text) =>
    parseKnown(text.replace(/^EPSG(?=\d)/, "EPSG:"));
