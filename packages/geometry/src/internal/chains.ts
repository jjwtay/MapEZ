/**
 * Joins the parts of rings that were cut where a map ends, along that edge.
 *
 * A ring that is cut is one or more chains, each from the edge of the map to
 * the edge of the map, and with the area on its left. From the end of a chain,
 * the way along the edge with the area on its left leads to the start of
 * another one, or of the same. A ring around a pole needs nothing more.
 */
import type { Position } from "./open-ring.js";
import { type ClosedRing, RingWriter } from "./ring-writer.js";
import { isOnPole, nearestTurn } from "./turns.js";

/** A part of a ring between two places at the edge of the map. */
export type Chain = readonly Position[];

/** The parts of a ring: chains, or all of it when it does not cross the edge of the map. */
export interface CutRing {
  readonly chains: readonly Chain[];
  readonly whole: ClosedRing | undefined;
}

/** The edge of a map, with the map on the left of the way along it. */
export interface Boundary {
  /** Where a place at the edge is on the way along it. */
  readonly placeOf: (position: Position) => number;
  /** Adds the way along the edge from one place to another, without the last one. */
  readonly walk: (writer: RingWriter, from: Position, to: Position) => void;
  /** Whether longitudes go on past 180 degrees from one chain to the next. */
  readonly goesOn: boolean;
}

export const isAlongPole = (from: Position, to: Position | undefined): boolean =>
  to !== undefined && isOnPole(from[1]) && isOnPole(to[1]);

/** The chain that follows each other one, along the edge of the map. */
function followers(chains: readonly Chain[], boundary: Boundary): ReadonlyMap<Chain, Chain> {
  const ends = chains.flatMap((chain) => {
    const [first, last] = [chain[0], chain.at(-1)];
    return first && last
      ? [
          { chain, isEnd: true, place: boundary.placeOf(last) },
          { chain, isEnd: false, place: boundary.placeOf(first) },
        ]
      : [];
  });
  ends.sort((a, b) => a.place - b.place || Number(b.isEnd) - Number(a.isEnd));
  const next = new Map<Chain, Chain>();
  const open: Chain[] = [];
  const started = new Set<Chain>();
  // Twice around, since the way from the last end leads past the place where this begins.
  for (const { chain, isEnd } of [...ends, ...ends]) {
    if (isEnd && !next.has(chain) && !open.includes(chain)) {
      open.push(chain);
    } else if (!isEnd && !started.has(chain)) {
      const before = open.pop();
      if (before) {
        next.set(before, chain);
        started.add(chain);
      }
    }
  }
  return next;
}

/** A chain whose longitudes go on from another one. */
function goingOn(chain: Chain, last: number | undefined): Chain {
  const [first] = chain[0] ?? [0];
  const by = last === undefined ? 0 : nearestTurn(first, last) - first;
  return by === 0 ? chain : chain.map(([lng, lat]): Position => [lng + by, lat]);
}

/** Joins chains to closed rings, along the edge of the map. */
export function joinChains(chains: readonly Chain[], boundary: Boundary): readonly ClosedRing[] {
  const next = followers(chains, boundary);
  const done = new Set<Chain>();
  const rings: ClosedRing[] = [];
  for (const first of chains) {
    const writer = new RingWriter();
    for (let chain: Chain | undefined = first; chain && !done.has(chain);) {
      done.add(chain);
      const own: Chain = boundary.goesOn ? goingOn(chain, writer.last) : chain;
      for (const [i, position] of own.slice(0, -1).entries()) {
        writer.add(...position, isAlongPole(position, own[i + 1]));
      }
      const follower: Chain | undefined = next.get(chain);
      const [end, start] = [own.at(-1), follower?.[0]];
      if (end && start) {
        boundary.walk(writer, end, start);
      }
      chain = follower;
    }
    const ring = writer.close(boundary.goesOn);
    if (ring) {
      rings.push(ring);
    }
  }
  return rings;
}
