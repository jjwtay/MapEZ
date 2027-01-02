import { parseLatLngBounds, type Parser } from "@mapez/element-core";
import type { Bounds } from "./rectangle.js";

/** Parses an area, as `"south, west, north, east"`. */
export const parseBounds: Parser<Bounds> = (text) => {
  const [southWest, northEast] = parseLatLngBounds(text) ?? [];
  return southWest && northEast && [southWest, northEast];
};

/** Parses the name of a reference system, also as Leaflet has it, without the colon. */
export const parseCrsOf =
  <Crs>(parseKnown: Parser<Crs>): Parser<Crs> =>
  (text) =>
    parseKnown(text.replace(/^EPSG(?=\d)/, "EPSG:"));
