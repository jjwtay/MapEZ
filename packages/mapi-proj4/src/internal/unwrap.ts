/** Closer to a pole than this, in degrees, is on it. */
const POLE = 90 - 1e-9;

/** Shifts a longitude by whole turns to the one nearest `target`. */
export function nearestTurn(lng: number, target: number): number {
  return lng + 360 * Math.round((target - lng) / 360);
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
export function unwrapRing(
  lngLats: ArrayLike<number>,
  start: number,
  end: number,
  near: number | undefined,
  out: Float64Array,
): number {
  let [min, max] = [Infinity, -Infinity];
  let written = lngLats[2 * start] ?? 0;
  let lng = near === undefined ? written : nearestTurn(written, near);
  let wasOnPole = false;
  for (let i = 2 * start; i < 2 * end; i += 2) {
    const next = lngLats[i] ?? 0;
    const lat = lngLats[i + 1] ?? 0;
    const isOnPole = Math.abs(lat) > POLE;
    lng = wasOnPole && isOnPole ? lng + next - written : nearestTurn(next, lng);
    written = next;
    wasOnPole = isOnPole;
    out[i] = lng;
    out[i + 1] = lat;
    if (lng < min) min = lng;
    if (lng > max) max = lng;
  }
  return (min + max) / 2;
}
