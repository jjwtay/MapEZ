/**
 * Cuts rings where a map ends, and joins the parts along the edge of the map.
 *
 * All copies of the world are laid over each other. A ring then is one or more
 * chains, each from the edge of the map to the edge of the map, and with the
 * area on its left. From the end of a chain, the way along the edge with the
 * area on its left leads to the start of another one, or of the same. A ring
 * around a pole needs nothing more: its way along the edge leads over the pole.
 */
import type { OpenRing, Position } from "./open-ring.js";
import { type ClosedRing, RingWriter } from "./ring-writer.js";
import { inFirstStrip, isEdge, splitEdge, stripOf } from "./strips.js";
import { isOnPole, TURN } from "./turns.js";

/** A part of a ring between two places at the edge of the map. */
type Chain = readonly Position[];

/** The parts of a ring: chains, or all of it when it does not cross the edge of the map. */
export interface CutRing {
  readonly chains: readonly Chain[];
  readonly whole: ClosedRing | undefined;
}

/** An edge of a ring that is all in one copy of the world. */
interface Step {
  readonly strip: number;
  readonly from: Position;
  readonly to: Position;
}

function stepsOf({ positions, turns }: OpenRing, east: number): readonly Step[] {
  const steps: Step[] = [];
  const [first = [0, 0]] = positions;
  const again: Position = [first[0] + turns * TURN, first[1]];
  for (const [i, start] of positions.entries()) {
    splitEdge(start, positions[i + 1] ?? again, east, (fromLng, fromLat, toLng, toLat) => {
      // An edge along that of the map has its area on the left: in the west when it goes up.
      const strip =
        fromLng === toLng && isEdge(fromLng, east)
          ? stripOf(fromLng, east) + (toLat > fromLat ? 0 : 1)
          : stripOf((fromLng + toLng) / 2, east);
      steps.push({
        strip,
        from: [inFirstStrip(fromLng, strip, east), fromLat],
        to: [inFirstStrip(toLng, strip, east), toLat],
      });
    });
  }
  return steps;
}

const isAlongPole = (from: Position, to: Position | undefined): boolean =>
  to !== undefined && isOnPole(from[1]) && isOnPole(to[1]);

/** Cuts a ring where the map ends. */
export function cutRing(ring: OpenRing, east: number): CutRing {
  const steps = stepsOf(ring, east);
  const before = (i: number): number =>
    i === 0 ? (steps.at(-1)?.strip ?? 0) - ring.turns : (steps[i - 1]?.strip ?? 0);
  const start = steps.findIndex(({ strip }, i) => strip !== before(i));
  if (start < 0) {
    const writer = new RingWriter();
    for (const { from, to } of steps) {
      writer.add(...from, isAlongPole(from, to));
    }
    return { chains: [], whole: writer.close() };
  }
  const chains: Position[][] = [];
  for (let i = 0; i < steps.length; i += 1) {
    const at = (start + i) % steps.length;
    const step = steps[at];
    if (step && (i === 0 || step.strip !== before(at))) {
      chains.push([step.from]);
    }
    if (step) {
      chains.at(-1)?.push(step.to);
    }
  }
  return { chains, whole: undefined };
}

/** The way around the map, counterclockwise from its southeast corner: up, west, down and east again. */
const TOP = 181;
const AROUND = 2 * TOP;
/** Where the north is passed, and the south, and the north again. */
const NORTH = 180.5;
const SOUTH = NORTH + TOP;

/** Where a place at the edge of the map is on the way around it. */
const placeOf = ([lng, lat]: Position, east: number): number =>
  lng === east ? lat + 90 : TOP + 90 - lat;

/** The chain that follows each other one, along the edge of the map. */
function followers(chains: readonly Chain[], east: number): ReadonlyMap<Chain, Chain> {
  const ends = chains.flatMap((chain) => {
    const [first, last] = [chain[0], chain.at(-1)];
    return first && last
      ? [
          { chain, isEnd: true, place: placeOf(last, east) },
          { chain, isEnd: false, place: placeOf(first, east) },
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

/** Goes along the edge of the map from the end of a chain, over the poles on the way. */
function walkEdge(writer: RingWriter, from: Position, to: Position, east: number): void {
  const start = placeOf(from, east);
  const place = placeOf(to, east);
  const end = place < start ? place + AROUND : place;
  const west = east - TURN;
  writer.add(...from, true);
  for (const [at, lat, first, second] of [
    [NORTH, 90, east, west],
    [SOUTH, -90, west, east],
    [NORTH + AROUND, 90, east, west],
  ] as const) {
    if (start < at && at < end) {
      writer.add(first, lat, true);
      writer.add(second, lat, true);
    }
  }
}

/** Joins chains to closed rings, along the edge of the map. */
export function joinChains(chains: readonly Chain[], east: number): readonly ClosedRing[] {
  const next = followers(chains, east);
  const done = new Set<Chain>();
  const rings: ClosedRing[] = [];
  for (const first of chains) {
    const writer = new RingWriter();
    for (let chain: Chain | undefined = first; chain && !done.has(chain);) {
      done.add(chain);
      const follower: Chain | undefined = next.get(chain);
      for (const [i, position] of chain.slice(0, -1).entries()) {
        writer.add(...position, isAlongPole(position, chain[i + 1]));
      }
      const [end, start] = [chain.at(-1), follower?.[0]];
      if (end && start) {
        walkEdge(writer, end, start, east);
      }
      chain = follower;
    }
    const ring = writer.close();
    if (ring) {
      rings.push(ring);
    }
  }
  return rings;
}
