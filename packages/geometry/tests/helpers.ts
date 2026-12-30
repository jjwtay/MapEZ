import type { MarkedRings, Rings } from "../src/index.js";

export type Position = readonly [lng: number, lat: number];

/** Rings of positions as this package takes them. */
export function ringsOf(...rings: readonly (readonly Position[])[]): Rings {
  let end = 0;
  return { lngLats: rings.flat(2), ringEnds: rings.map((ring) => (end += ring.length)) };
}

/** The positions of each ring. */
export function positionsOf({ lngLats, ringEnds }: Rings): readonly (readonly Position[])[] {
  return Array.from(ringEnds, (end, i) => {
    const start = i === 0 ? 0 : (ringEnds[i - 1] ?? 0);
    return Array.from({ length: end - start }, (_, j): Position => [
      lngLats[2 * (start + j)] ?? Number.NaN,
      lngLats[2 * (start + j) + 1] ?? Number.NaN,
    ]);
  });
}

/** A box, counterclockwise from its southwest corner. */
export const box = (west: number, south: number, east: number, north: number) =>
  [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ] as const satisfies readonly Position[];

/** Twice the area of a closed ring in degrees, negative if it goes clockwise. */
export const doubleArea = (ring: readonly Position[]): number =>
  ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[i + 1] ?? [x, y];
    return sum + x * nextY - nextX * y;
  }, 0);

/** The edges of an area that are a border, or those that are not. */
export function edgesOf(area: MarkedRings, isCut: boolean): readonly (readonly Position[])[] {
  let at = 0;
  return positionsOf(area).flatMap((ring) => {
    const start = at;
    at += ring.length;
    return ring.slice(0, -1).flatMap((from, i) => {
      const to = ring[i + 1];
      return to && (area.cuts[start + i] === 1) === isCut ? [[from, to]] : [];
    });
  });
}

/** Whether a place is in an area, with the rule "evenodd". Its longitudes can go on past 180 degrees. */
export function isIn(area: Rings, lng: number, lat: number): boolean {
  return [-720, -360, 0, 360, 720].some((turn) => {
    let isInside = false;
    for (const ring of positionsOf(area)) {
      for (const [i, [ax, ay]] of ring.entries()) {
        const [bx, by] = ring[i + 1] ?? ring[0] ?? [ax, ay];
        if (ay > lat !== by > lat && lng + turn < ((bx - ax) * (lat - ay)) / (by - ay) + ax) {
          isInside = !isInside;
        }
      }
    }
    return isInside;
  });
}

/** A copy in the order of its texts. */
export function sorted<T>(all: readonly T[]): readonly T[] {
  const copy = [...all];
  copy.sort((a, b) => (String(a) < String(b) ? -1 : 1));
  return copy;
}

/** A copy from its end to its start. */
export const reversed = <T>(all: readonly T[]): readonly T[] =>
  all.map((own, i) => all[all.length - 1 - i] ?? own);

/** How long some edges are together, in degrees. */
export const lengthOf = (edges: readonly (readonly Position[])[]): number =>
  edges.reduce((sum, [a = [0, 0], b = [0, 0]]) => sum + Math.hypot(a[0] - b[0], a[1] - b[1]), 0);

/** A ring around the earth with a position each 30 degrees. */
export const parallel = (lat: number, start = 0, direction = 1): readonly Position[] =>
  Array.from({ length: 13 }, (_, i) => [start + direction * 30 * i, lat]);
