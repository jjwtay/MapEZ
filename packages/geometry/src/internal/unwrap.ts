import type { Rings } from "../types.js";
import { isOnPole, nearestTurn, TURN } from "./turns.js";

/** Closer than this, in degrees, two longitudes are the same. */
const SAME = 1e-9;

/** The positions of a closed ring with three corners. */
const SMALLEST = 4;

/** What to read as rings: only what has its first position again at the end, or all of it. */
type Closing = "if-repeated" | "always";

const isSame = (a: number, b: number): boolean => Math.abs(a - b) < SAME;

/** Whether two positions are the same place, also when they are whole turns apart. */
const isSamePlace = (lngLats: ArrayLike<number>, a: number, b: number): boolean =>
  isSame(nearestTurn(lngLats[2 * a] ?? 0, lngLats[2 * b] ?? 0), lngLats[2 * b] ?? 0) &&
  lngLats[2 * a + 1] === lngLats[2 * b + 1];

/**
 * Whether a ring is a band around the earth with corners only at one meridian,
 * such as at 180 and -180. With the short way, it would have no width.
 */
function isBand(lngLats: ArrayLike<number>, start: number, end: number): boolean {
  const first = lngLats[2 * start] ?? 0;
  let hasTurn = false;
  for (let i = 2 * start; i < 2 * end; i += 2) {
    const lng = lngLats[i] ?? 0;
    // Most rings end this at their second position.
    if (!isSame(nearestTurn(lng, first), first)) {
      return false;
    }
    hasTurn ||= !isSame(lng, first);
  }
  return hasTurn;
}

/**
 * By how many turns a step along a pole is longer than the short way. One of
 * whole turns is not: it is the way along all of the edge of the map.
 */
function turnsTooLong(step: number): number {
  const turns = Math.round(step / TURN);
  return Math.abs(step) > TURN / 2 && !isSame(step, turns * TURN) ? turns : 0;
}

/**
 * Writes a ring with longitudes that go on past 180° instead of jumping to the
 * other side: each is the nearest to the one before it.
 *
 * @param start - The first position of the ring, and `end` the one after its last.
 * @param near - Where the ring is, for one that belongs to another. Without it, the first
 * longitude stays as it is.
 * @returns The longitude in the middle of the ring.
 */
function unwrapRing(
  lngLats: ArrayLike<number>,
  start: number,
  end: number,
  near: number | undefined,
  out: Float64Array,
  closing: Closing,
): number {
  const isRing =
    closing === "always" || (end - start >= SMALLEST && isSamePlace(lngLats, start, end - 1));
  const isWritten = isRing && isBand(lngLats, start, end);
  let written = lngLats[2 * start] ?? 0;
  let lng = near === undefined ? written : nearestTurn(written, near);
  let [min, max] = [lng, lng];
  let wasOnPole = false;
  /** How many turns the steps along a pole are too long, if the ring needs the short way there. */
  let tooLong = 0;
  for (let i = 2 * start; i < 2 * end; i += 2) {
    const next = lngLats[i] ?? 0;
    const lat = lngLats[i + 1] ?? 0;
    const isPole = isOnPole(lat);
    if (isWritten || (wasOnPole && isPole)) {
      lng += next - written;
      tooLong += turnsTooLong(next - written);
    } else {
      lng = nearestTurn(next, lng);
    }
    written = next;
    wasOnPole = isPole;
    out[i] = lng;
    out[i + 1] = lat;
    if (lng < min) min = lng;
    if (lng > max) max = lng;
  }
  if (isRing && tooLong !== 0) {
    const first = out[2 * start] ?? 0;
    const turns = Math.round((nearestTurn(first, lng) - first) / TURN);
    if (turns === tooLong) {
      return shortenPoles(out, start, end);
    }
  }
  return (min + max) / 2;
}

/** Takes the short way along the poles, in a ring that has the long one. Gives its middle. */
function shortenPoles(out: Float64Array, start: number, end: number): number {
  let [min, max] = [Infinity, -Infinity];
  let shift = 0;
  let last = out[2 * start] ?? 0;
  for (let i = 2 * start; i < 2 * end; i += 2) {
    const lng = out[i] ?? 0;
    if (i > 2 * start && isOnPole(out[i - 1] ?? 0) && isOnPole(out[i + 1] ?? 0)) {
      shift += TURN * turnsTooLong(lng - last);
    }
    last = lng;
    out[i] = lng - shift;
    min = Math.min(min, lng - shift);
    max = Math.max(max, lng - shift);
  }
  return (min + max) / 2;
}

/** Writes all rings as {@link unwrapRings} does, which is for lines too. */
export function unwrapAll(
  { lngLats, ringEnds }: Rings,
  out: Float64Array,
  closing: Closing,
): Float64Array {
  let middle: number | undefined;
  for (let ring = 0, start = 0; ring < ringEnds.length; ring += 1) {
    const end = ringEnds[ring] ?? start;
    const own = unwrapRing(lngLats, start, end, middle, out, closing);
    middle ??= own;
    start = end;
  }
  return out;
}

/**
 * Lets the longitudes of lines or rings go on past 180 degrees, instead of
 * jumping to -180. Each position is the short way from the one before it, so
 * `170, -170` and `170, 190` both become `170, 190`.
 *
 * - The first position of the first ring stays where it is. All other rings,
 *   such as holes, are put where that ring is.
 * - A step along a pole is taken as it is written, since data can go around a
 *   pole along the edge of the map, such as from 180, -90 to -180, -90.
 *
 * What is a ring says more about what is meant, so these need their first
 * position again at the end:
 *
 * - A sector from 170 to -170 that ends at a pole is 20 degrees wide there
 *   too, since it would go around the earth with the step as it is written.
 * - A band around the earth with corners only at one meridian, such as at 180
 *   and -180, is taken as it is written. It has no width with the short way.
 *
 * @param rings - The rings.
 * @param out - An array to write the positions into, at least as long as
 * `rings.lngLats`. It can be that array itself. Without it, a new one is made.
 * @returns `out`, with longitude, latitude, longitude, latitude and so on.
 *
 * @example
 * ```ts
 * unwrapRings({ lngLats: [170, 0, -170, 0], ringEnds: [2] }); // 170, 0, 190, 0
 * ```
 */
export function unwrapRings(
  rings: Rings,
  out: Float64Array = new Float64Array(rings.lngLats.length),
): Float64Array {
  return unwrapAll(rings, out, "if-repeated");
}
