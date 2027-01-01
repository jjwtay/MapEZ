import type { LatLngAlt } from "@mapez/mapi";
import type { MapPoint, PlaceInImage, PointInCrs } from "../types.js";

// Reference systems --------------------------------------------------------

/** One name for each reference system that is the same with x first. */
const nameOf = (crs: string): string =>
  crs.replace(/^EPSG:900913$/, "EPSG:3857").replace(/^CRS:84$/, "EPSG:4326");

/**
 * Whether two reference systems are the same when x is first, such as `CRS:84` and `EPSG:4326`.
 *
 * @param one - The name of one, such as `EPSG:3857`.
 * @param other - The name of the other.
 * @returns `true` if they are. One without a name is not the same as any.
 */
export const isSameCrs = (one: string | undefined, other: string | undefined): boolean =>
  one !== undefined && other !== undefined && nameOf(one) === nameOf(other);

/** The radius of the earth in web mercator, which takes it for a sphere. */
const RADIUS = 6378137;
/** Where the maps of web mercator end, which makes them square. */
const MAX_LATITUDE = 85.0511287798;

/**
 * How long a unit of a reference system is, in meters.
 *
 * @param crs - The name of the system, such as `EPSG:3857`.
 * @returns The length of a degree at the equator for `EPSG:4326` and `CRS:84`, and else 1.
 */
export const metersPerUnit = (crs: string): number =>
  isSameCrs(crs, "EPSG:4326") ? (Math.PI * RADIUS) / 180 : 1;

/**
 * Converts a place in degrees to web mercator, or to degrees with x first.
 *
 * @param crs - The reference system: `EPSG:3857`, `EPSG:4326` or `CRS:84`.
 * @param place - The place, as in `@mapez/mapi`. Its altitude does not matter.
 * @returns The place in the units of the system.
 * @throws For any other system. Convert the place yourself then, such as with `Proj4Projection` of
 * `@mapez/mapi-proj4`.
 *
 * @example
 * ```ts
 * pointIn("EPSG:3857", { lat: 52, lng: 5 }); // [556597.45, 6800125.45]
 * ```
 */
export function pointIn(crs: string, { lat, lng }: LatLngAlt): PointInCrs {
  if (isSameCrs(crs, "EPSG:4326")) {
    return [lng, lat];
  }
  if (!isSameCrs(crs, "EPSG:3857")) {
    throw new Error(
      `Only web mercator and degrees are known here. Convert the place to ${crs} yourself, such as with @mapez/mapi-proj4`,
    );
  }
  const radians = Math.PI / 180;
  const sine = Math.sin(Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat)) * radians);
  return [RADIUS * lng * radians, (RADIUS * Math.log((1 + sine) / (1 - sine))) / 2];
}

// Images -------------------------------------------------------------------

/** What makes up for the last digits that are lost between a pixel, its degrees and a pixel again. */
const ROUNDING = 1e-6;

/**
 * The pixel that a part of the width or the height of an image is in.
 *
 * @param part - From 0 to 1, as in a {@link PartOfImage}.
 * @param length - The width or the height of the image, in pixels.
 * @returns The pixel, from 0.
 */
export const pixelAt = (part: number, length: number): number =>
  Math.min(Math.floor(part * length + ROUNDING), length - 1);

/** It is odd, so that the place is in the middle of a pixel. */
const IMAGE_SIZE = 101;

/**
 * A small image of a map around a place, to ask a server about it. It is for maps that do not have
 * the image that is clicked, or its address.
 *
 * @param place - The place as the map shows it.
 * @returns An image of 101 x 101 pixels with the place in its middle.
 *
 * @example
 * ```ts
 * const point = pointIn("EPSG:3857", { lat: 52, lng: 5 });
 * const place = imageAround({ crs: "EPSG:3857", point, resolution: 10 });
 * ```
 */
export function imageAround({ crs, point: [x, y], resolution }: MapPoint): PlaceInImage {
  const half = (IMAGE_SIZE / 2) * resolution;
  return {
    crs,
    box: [x - half, y - half, x + half, y + half],
    width: IMAGE_SIZE,
    height: IMAGE_SIZE,
    at: [0.5, 0.5],
  };
}
