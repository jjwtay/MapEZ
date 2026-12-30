/** Cuts rings at the meridian where a map ends. All copies of the world are laid over each other. */
import { type Boundary, type CutRing, isAlongPole } from "./chains.js";
import type { OpenRing, Position } from "./open-ring.js";
import { RingWriter } from "./ring-writer.js";
import { inFirstStrip, isEdge, splitEdge, stripOf } from "./strips.js";
import { TURN } from "./turns.js";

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

/** Cuts a ring at the meridian. */
export function cutRingAtMeridian(ring: OpenRing, east: number): CutRing {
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

/** The edge of a map that ends at a meridian: up in the east, down in the west, and over the poles. */
export const meridianBoundary = (east: number): Boundary => ({
  placeOf: (position) => placeOf(position, east),
  walk: (writer, from, to) => walkEdge(writer, from, to, east),
  goesOn: false,
});
