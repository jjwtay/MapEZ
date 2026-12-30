import type { MapEdge, MarkedRings, Rings } from "../types.js";
import { cutRing, joinChains } from "./chains.js";
import { doubleArea, type OpenRing, openRing, type Position } from "./open-ring.js";
import type { ClosedRing } from "./ring-writer.js";
import { eastOf } from "./strips.js";
import { unwrapAll } from "./unwrap.js";

/** Whether a place is in a closed ring. */
function isInside([lng, lat]: Position, ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 1; i < ring.length; i += 1) {
    const [[ax, ay], [bx, by]] = [ring[i - 1] ?? [0, 0], ring[i] ?? [0, 0]];
    if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
  }
  return inside;
}

/** The outline that a hole is in: that around most of its positions, since it can touch another. */
function outlineAround(
  { positions: hole }: ClosedRing,
  outlines: readonly ClosedRing[],
): ClosedRing | undefined {
  let [found, most]: [ClosedRing | undefined, number] = [undefined, 0];
  for (const outline of outlines) {
    const count = hole.filter((position) => isInside(position, outline.positions)).length;
    if (count > most) {
      [found, most] = [outline, count];
    }
  }
  return found;
}

function written(rings: readonly ClosedRing[]): MarkedRings {
  let end = 0;
  return {
    lngLats: Float64Array.from(rings.flatMap(({ positions }) => positions.flat())),
    ringEnds: Uint32Array.from(rings, ({ positions }) => (end += positions.length)),
    cuts: Uint8Array.from(rings.flatMap(({ cuts }) => cuts.map(Number))),
  };
}

/**
 * Cuts an area where a map ends, into one area for each part of it. They are
 * as GeoJSON wants polygons (RFC 7946): not across 180 degrees, closed, with
 * the outline counterclockwise and the holes clockwise.
 *
 * - **Holes** are cut too, and each part has those that are in it.
 * - **Around a pole**, a ring gets the way along the edge of the map and the
 *   pole. The pole is the one on whose side the ring is.
 * - **What is no border**, since it is only there because the map ends, is
 *   marked in {@link MarkedRings.cuts}.
 * - **A border at the edge of the map** stays one. So do the edges at 180
 *   degrees of an area that a file has cut there already.
 *
 * For a map that repeats the world, a shape does not have to be cut: see
 * {@link unwrapRings} and {@link aroundPoles}.
 *
 * @param area - The area. Its first ring is the outline, and the others are
 * holes in it. Each position is the short way from the one before it, as with
 * {@link unwrapRings}. The last position of a ring can be its first one again.
 * @param edge - Where to cut it. Without it, at 180 degrees.
 * @returns The areas, with longitudes between both ends of the map, such as
 * from -180 to 180. Nothing if the outline has no area.
 * @throws RangeError if the longitude of the edge is not finite.
 *
 * @example
 * ```ts
 * const fiji = { lngLats: [177, -19, -179, -19, -179, -16, 177, -16], ringEnds: [4] };
 * for (const { lngLats, cuts } of cutArea(fiji)) {
 *   // One from -180 to -179, and one from 177 to 180. Their edges at 180 degrees have a 1 in `cuts`.
 * }
 * ```
 */
export function cutArea(
  area: Rings,
  edge: MapEdge = { type: "meridian", longitude: 180 },
): readonly MarkedRings[] {
  const east = eastOf(edge);
  const positions = unwrapAll(area, new Float64Array(area.lngLats.length), "always");
  const outline = openRing(positions, area.ringEnds, 0, east);
  if (outline === undefined) {
    return [];
  }
  const holes: OpenRing[] = [];
  for (let ring = 1; ring < area.ringEnds.length; ring += 1) {
    const hole = openRing(positions, area.ringEnds, ring, east);
    if (hole) {
      holes.push(hole);
    }
  }
  const [cutOutline, cutHoles] = [cutRing(outline, east), holes.map((hole) => cutRing(hole, east))];
  const wholeHoles = cutHoles.flatMap(({ whole }) => whole ?? []);
  if (cutOutline.chains.length === 0) {
    return cutOutline.whole ? [written([cutOutline.whole, ...wholeHoles])] : [];
  }
  const chains = [cutOutline, ...cutHoles].flatMap((ring) => ring.chains);
  const outlines = joinChains(chains, east).filter((ring) => doubleArea(ring.positions) > 0);
  const inEach = new Map(outlines.map((ring): [ClosedRing, ClosedRing[]] => [ring, [ring]]));
  for (const hole of wholeHoles) {
    const around = outlineAround(hole, outlines);
    if (around) {
      inEach.get(around)?.push(hole);
    }
  }
  return Array.from(inEach.values(), written);
}
