import type { MarkedRings, RepeatingMap, Rings } from "../types.js";
import { isOnPole, nearestTurn, poleOf, startOf, TURN } from "./turns.js";

/** How far beside the edge of the map its positions are, in degrees, to be on the right side of it. */
const BESIDE_EDGE = 1e-9;

/** The degrees between two positions on the way along the edge, which is a curve on some maps. */
const STEP = 1;

/** A position, and whether the edge from there to the next one is no border. */
type Position = readonly [lng: number, lat: number, isCut: boolean];

/** Where a ring crosses the edge of the map. */
interface Crossing {
  /** The number of the position before it. */
  readonly after: number;
  readonly lng: number;
  readonly lat: number;
}

/** How many turns to the east a ring goes around the earth, from its two ends. */
function turnsOf({ lngLats }: Rings, start: number, end: number): number {
  const [first, last] = [lngLats[2 * start] ?? 0, lngLats[2 * end - 2] ?? 0];
  return end > start ? Math.round((nearestTurn(first, last) - first) / TURN) : 0;
}

function positionsOf({ lngLats }: Rings, start: number, end: number): readonly Position[] {
  return Array.from({ length: end - start }, (_, i): Position => {
    const at = 2 * (start + i);
    const lat = lngLats[at + 1] ?? 0;
    const isAlongPole = i + 1 < end - start && isOnPole(lat) && isOnPole(lngLats[at + 3] ?? 0);
    return [lngLats[at] ?? 0, lat, isAlongPole];
  });
}

/** A ring without its last position, if that is the first one again. */
function opened(ring: readonly Position[]): readonly Position[] {
  const [first, last] = [ring[0], ring.at(-1)];
  const isClosed =
    first !== undefined &&
    last !== undefined &&
    ring.length > 1 &&
    first[1] === last[1] &&
    nearestTurn(first[0], last[0]) === last[0];
  return isClosed ? ring.slice(0, -1) : ring;
}

/**
 * Finds where a ring crosses the edge of the map closest to the pole. From
 * there, the way to the pole does not cross the ring.
 */
function crossingNear(
  pole: number,
  ring: readonly Position[],
  turn: number,
  { edge, latitudeBetween }: Required<RepeatingMap>,
): Crossing | undefined {
  let nearest: Crossing | undefined;
  for (const [i, [from, fromLat]] of ring.entries()) {
    const [to, toLat] = ring[i + 1] ?? [(ring[0]?.[0] ?? 0) + turn * TURN, ring[0]?.[1] ?? 0];
    const lng = edge + TURN * Math.ceil((Math.min(from, to) - edge) / TURN);
    if ((to - from) * turn > 0 && lng <= Math.max(from, to)) {
      const lat = latitudeBetween(fromLat, toLat, (lng - from) / (to - from));
      if (nearest === undefined || Math.abs(pole - lat) < Math.abs(pole - nearest.lat)) {
        nearest = { after: i, lng, lat };
      }
    }
  }
  return nearest;
}

/** Starts a ring at the edge of the map, and goes from its end along that to the pole and back. */
function withPole(
  ring: readonly Position[],
  turn: number,
  map: Required<RepeatingMap>,
): readonly Position[] {
  const pole = 90 * poleOf(ring.map(([, lat]) => lat));
  const crossing = crossingNear(pole, ring, turn, map);
  if (crossing === undefined) {
    return ring;
  }
  const { after, lng: start, lat } = crossing;
  const end = start + turn * TURN;
  const [atStart, atEnd] = [start + turn * BESIDE_EDGE, end - turn * BESIDE_EDGE];
  const onward = [
    ...ring.slice(after + 1),
    ...ring.slice(0, after + 1).map(([lng, y, isCut]): Position => [lng + turn * TURN, y, isCut]),
  ].map(([lng, y, isCut]): Position => {
    if (Math.abs(lng - start) < BESIDE_EDGE) return [atStart, y, isCut];
    return Math.abs(lng - end) < BESIDE_EDGE ? [atEnd, y, isCut] : [lng, y, isCut];
  });
  const steps = Math.max(1, Math.ceil(Math.abs(pole - lat) / STEP));
  const toPole = Array.from({ length: steps + 1 }, (_, i) => lat + ((pole - lat) * i) / steps);
  return [
    [atStart, lat, false],
    ...onward,
    ...toPole.map((y): Position => [atEnd, y, true]),
    ...toPole.map((_, i): Position => [atStart, toPole[steps - i] ?? lat, i < steps]),
  ];
}

/** Moves a ring by whole turns, so that its middle is the nearest to `target`. */
function movedTo(target: number | undefined, ring: readonly Position[]) {
  let [min, max] = [Infinity, -Infinity];
  for (const [lng] of ring) {
    min = Math.min(min, lng);
    max = Math.max(max, lng);
  }
  const middle = (min + max) / 2;
  const by = target === undefined ? 0 : nearestTurn(middle, target) - middle;
  return {
    middle: middle + by,
    ring: by === 0 ? ring : ring.map(([lng, lat, isCut]): Position => [lng + by, lat, isCut]),
  };
}

const inDegrees = (from: number, to: number, part: number): number => from + (to - from) * part;

/**
 * Adds the way along the edge of the map and the pole to each ring that goes
 * around a pole, so that it has an area on a map that repeats the world. The
 * area stays in one piece. To get one for a map that shows the world once, or
 * for GeoJSON, use {@link cutArea}.
 *
 * The pole is the one on whose side the ring is.
 *
 * @param rings - The rings of an area, with longitudes that go on past 180
 * degrees, as {@link unwrapRings} writes them.
 * @param map - Where the map ends, and how a line goes on it.
 * @returns The rings, or `undefined` if none of them goes around a pole.
 *
 * @example
 * ```ts
 * // Everything to the north of 70 degrees.
 * const ring = { lngLats: [0, 70, 90, 70, 180, 70, -90, 70, 0, 70], ringEnds: [5] };
 * const area = aroundPoles({ ...ring, lngLats: unwrapRings(ring) }) ?? ring;
 * ```
 */
export function aroundPoles(
  rings: Rings,
  { edge = 180, latitudeBetween = inDegrees }: RepeatingMap = {},
): MarkedRings | undefined {
  const starts = Array.from(rings.ringEnds, (_, i) => startOf(rings.ringEnds, i));
  const turns = starts.map((start, i) => turnsOf(rings, start, rings.ringEnds[i] ?? start));
  // Most areas are not around a pole, so they are left without a copy.
  if (!turns.some((turn) => Math.abs(turn) === 1)) {
    return undefined;
  }
  const all = starts.map((start, i) => {
    const ring = positionsOf(rings, start, rings.ringEnds[i] ?? start);
    const turn = turns[i] ?? 0;
    return Math.abs(turn) === 1 ? withPole(opened(ring), turn, { edge, latitudeBetween }) : ring;
  });
  let middle: number | undefined;
  let count = 0;
  const lngLats: number[] = [];
  const cuts: number[] = [];
  const ringEnds = all.map((positions) => {
    const moved = movedTo(middle, positions);
    middle ??= moved.middle;
    for (const [lng, lat, isCut] of moved.ring) {
      lngLats.push(lng, lat);
      cuts.push(isCut ? 1 : 0);
    }
    count += positions.length;
    return count;
  });
  return {
    lngLats: Float64Array.from(lngLats),
    ringEnds: Uint32Array.from(ringEnds),
    cuts: Uint8Array.from(cuts),
  };
}
