import type { OpenRing, Position } from "./open-ring.js";
import { poleOf, TURN } from "./turns.js";

/** Whether a place is in a closed ring on a flat map. */
export function isInside([x, y]: Position, ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 1; i < ring.length; i += 1) {
    const [[ax, ay], [bx, by]] = [ring[i - 1] ?? [0, 0], ring[i] ?? [0, 0]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Whether a place on the earth is in a ring, in any copy of the world. If the
 * ring is around the earth, that is on the side of the pole that it is around.
 */
export function containsPlace({ positions, turns }: OpenRing, [lng, lat]: Position): boolean {
  const [first = [0, 0]] = positions;
  const again: Position = [first[0] + turns * TURN, first[1]];
  /** How often the ring is passed on the way from the place to the north. */
  let count = 0;
  for (const [i, [ax, ay]] of positions.entries()) {
    const [bx, by] = positions[i + 1] ?? again;
    const [west, east] = [Math.min(ax, bx), Math.max(ax, bx)];
    const x = lng + TURN * Math.ceil((west - lng) / TURN);
    if (x < east && ay + ((by - ay) * (x - ax)) / (bx - ax) > lat) {
      count += 1;
    }
  }
  const isNorth = turns !== 0 && poleOf(positions.map(([, y]) => y)) > 0;
  return count % 2 === (isNorth ? 0 : 1);
}
