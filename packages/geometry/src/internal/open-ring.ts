import type { Rings } from "../types.js";
import { snapped } from "./strips.js";
import { nearestTurn, poleOf, startOf, TURN } from "./turns.js";

export type Position = readonly [lng: number, lat: number];

/** A ring without its first position again at the end, and without positions that repeat the one before. */
export interface OpenRing {
  /** Their longitudes go on past 180 degrees. */
  readonly positions: readonly Position[];
  /** How many turns to the east its first position is away when the ring gets back to it. */
  readonly turns: number;
}

/** Twice the area of a ring in degrees. It is negative when the ring goes clockwise. */
export const doubleArea = (ring: readonly Position[]): number =>
  ring.reduce((sum, [lng, lat], i) => {
    const [nextLng, nextLat] = ring[i + 1] ?? ring[0] ?? [lng, lat];
    return sum + lng * nextLat - nextLng * lat;
  }, 0);

/** The same ring from its end to its start. It begins at the same position. */
function reversed({ positions, turns }: OpenRing): OpenRing {
  const back = positions.map((first, i): Position => {
    const [lng, lat] = positions[positions.length - i] ?? first;
    return i === 0 ? first : [lng - turns * TURN, lat];
  });
  return { positions: back, turns: -turns };
}

/** Whether the inside of a ring is on its left: that with the pole, if it goes around the earth. */
const isCounterclockwise = ({ positions, turns }: OpenRing): boolean =>
  turns === 0 ? doubleArea(positions) > 0 : turns * poleOf(positions.map(([, lat]) => lat)) > 0;

/**
 * Reads a ring so that what is on its left is in the area: the outline
 * counterclockwise, and holes clockwise.
 *
 * @param positions - The positions of all rings, which go on past 180 degrees.
 * @param east - Where the map ends. What is almost there is put there.
 * @returns The ring, or `undefined` if it has no area.
 */
export function openRing(
  positions: ArrayLike<number>,
  ringEnds: Rings["ringEnds"],
  ring: number,
  east: number,
): OpenRing | undefined {
  const [start, end] = [startOf(ringEnds, ring), ringEnds[ring] ?? 0];
  const all: Position[] = [];
  for (let i = start; i < end; i += 1) {
    const [lng, lat] = [snapped(positions[2 * i] ?? 0, east), positions[2 * i + 1] ?? 0];
    const last = all.at(-1);
    if (last?.[0] !== lng || last[1] !== lat) {
      all.push([lng, lat]);
    }
  }
  const [first, last] = [all[0], all.at(-1)];
  if (first === undefined || last === undefined) {
    return undefined;
  }
  const turns = Math.round((nearestTurn(first[0], last[0]) - first[0]) / TURN);
  if (all.length > 1 && last[0] === first[0] + turns * TURN && last[1] === first[1]) {
    all.pop();
  }
  const open = { positions: all, turns };
  if (turns === 0 && (all.length < 3 || doubleArea(all) === 0)) {
    return undefined;
  }
  return isCounterclockwise(open) === (ring === 0) ? open : reversed(open);
}
