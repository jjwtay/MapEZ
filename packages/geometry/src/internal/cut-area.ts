import type { CircleEdge, MapEdge, MarkedRings, MeridianEdge, Rings } from "../types.js";
import { joinChains } from "./chains.js";
import { Circle } from "./circle.js";
import { containsPlace, isInside } from "./contains.js";
import { cutRingAtMeridian, meridianBoundary } from "./meridian.js";
import { doubleArea, type OpenRing, openRing, type Position } from "./open-ring.js";
import type { ClosedRing } from "./ring-writer.js";
import { eastOf, snapped } from "./strips.js";
import { unwrapAll } from "./unwrap.js";

/** The outline of an area and its holes, each with the area on its left. */
interface OpenArea {
  readonly outline: OpenRing;
  readonly holes: readonly OpenRing[];
}

/** Reads an area. It gives nothing if the outline has no area. */
function openArea(area: Rings, snap?: (lng: number) => number): OpenArea | undefined {
  const positions = unwrapAll(area, new Float64Array(area.lngLats.length), "always");
  const outline = openRing(positions, area.ringEnds, 0, snap);
  if (outline === undefined) {
    return undefined;
  }
  const holes: OpenRing[] = [];
  for (let ring = 1; ring < area.ringEnds.length; ring += 1) {
    const hole = openRing(positions, area.ringEnds, ring, snap);
    if (hole) {
      holes.push(hole);
    }
  }
  return { outline, holes };
}

/**
 * Puts each hole into the outline around most of its positions, since it can
 * touch another one.
 *
 * @param onMap - A ring as it is on a flat map.
 */
function withHoles(
  outlines: readonly ClosedRing[],
  holes: readonly ClosedRing[],
  onMap: (ring: ClosedRing) => readonly Position[] = ({ positions }) => positions,
): readonly (readonly ClosedRing[])[] {
  const areas = outlines.map((outline) => ({ around: onMap(outline), rings: [outline] }));
  for (const hole of holes) {
    const positions = onMap(hole);
    let [found, most]: [ClosedRing[] | undefined, number] = [undefined, 0];
    for (const { around, rings } of areas) {
      const count = positions.filter((position) => isInside(position, around)).length;
      if (count > most) {
        [found, most] = [rings, count];
      }
    }
    found?.push(hole);
  }
  return areas.map(({ rings }) => rings);
}

function written(rings: readonly ClosedRing[]): MarkedRings {
  let end = 0;
  return {
    lngLats: Float64Array.from(rings.flatMap(({ positions }) => positions.flat())),
    ringEnds: Uint32Array.from(rings, ({ positions }) => (end += positions.length)),
    cuts: Uint8Array.from(rings.flatMap(({ cuts }) => cuts.map(Number))),
  };
}

function cutAtMeridian(area: Rings, edge: MeridianEdge): readonly MarkedRings[] {
  const east = eastOf(edge);
  const open = openArea(area, (lng) => snapped(lng, east));
  if (open === undefined) {
    return [];
  }
  const outline = cutRingAtMeridian(open.outline, east);
  const holes = open.holes.map((hole) => cutRingAtMeridian(hole, east));
  const wholeHoles = holes.flatMap(({ whole }) => whole ?? []);
  if (outline.chains.length === 0) {
    return outline.whole ? [written([outline.whole, ...wholeHoles])] : [];
  }
  const chains = [outline, ...holes].flatMap((ring) => ring.chains);
  const outlines = joinChains(chains, meridianBoundary(east)).filter(
    ({ positions }) => doubleArea(positions) > 0,
  );
  return withHoles(outlines, wholeHoles).map(written);
}

/** The degrees between two positions on the flat map, where edges are curves. */
const STEP = 1;

/** A ring on the flat map of a circle. */
const onMapOf =
  (circle: Circle) =>
  ({ positions }: ClosedRing): readonly Position[] =>
    positions.flatMap((from, i) => {
      const [[lng, lat], [toLng, toLat]] = [from, positions[i + 1] ?? from];
      const steps = Math.max(1, Math.ceil(Math.hypot(toLng - lng, toLat - lat) / STEP));
      return Array.from({ length: steps }, (_, step) =>
        circle.onMap([lng + ((toLng - lng) * step) / steps, lat + ((toLat - lat) * step) / steps]),
      );
    });

function cutAtCircle(area: Rings, edge: CircleEdge): readonly MarkedRings[] {
  const circle = new Circle(edge);
  const open = openArea(area);
  if (open === undefined) {
    return [];
  }
  const cut = [open.outline, ...open.holes].map((ring) => circle.cutRing(ring));
  const chains = cut.flatMap((ring) => ring.chains);
  const whole = cut.flatMap((ring) => ring.whole ?? []);
  const onMap = onMapOf(circle);
  const isOutline = (ring: ClosedRing): boolean => doubleArea(onMap(ring)) > 0;
  let areas: readonly (readonly ClosedRing[])[];
  if (chains.length > 0) {
    const outlines = joinChains(chains, circle).filter(isOutline);
    areas = outlines.length === 1 ? [[...outlines, ...whole]] : withHoles(outlines, whole, onMap);
  } else {
    // On the map, a hole can be around the area, and the outline around what is not in it.
    const outline =
      whole.find(isOutline) ?? (isAround(open, whole, edge) ? circle.ring() : undefined);
    areas = outline ? [[outline, ...whole.filter((ring) => ring !== outline)]] : [];
  }
  return areas.map((rings) => written(placedNear(circle, rings)));
}

/** Whether all of a circle is in an area, if no ring crosses it, and none in it is around the area. */
function isAround(
  { outline, holes }: OpenArea,
  whole: readonly ClosedRing[],
  { center: { lng, lat } }: CircleEdge,
): boolean {
  // What is around holes is in the area. Without one, no border is near the middle.
  return (
    whole.length > 0 ||
    (containsPlace(outline, [lng, lat]) && !holes.some((hole) => containsPlace(hole, [lng, lat])))
  );
}

/** Moves the rings of an area by whole turns: the outline to the middle of the circle, and holes to it. */
function placedNear(circle: Circle, rings: readonly ClosedRing[]): readonly ClosedRing[] {
  let middle: number | undefined;
  return rings.map(({ positions, cuts }) => {
    const { by, middle: own } = circle.shiftOf(positions, middle);
    middle ??= own;
    return {
      positions: by === 0 ? positions : positions.map(([lng, lat]): Position => [lng + by, lat]),
      cuts,
    };
  });
}

/**
 * Cuts an area where a map ends, into one area for each part of it. At 180
 * degrees, they are as GeoJSON wants polygons (RFC 7946): not across that
 * meridian, closed, with the outline counterclockwise and the holes clockwise.
 *
 * - **Holes** are cut too, and each part has those that are in it.
 * - **Around a pole**, a ring gets the way along the edge of the map and the
 *   pole. The pole is the one on whose side the ring is.
 * - **What is no border**, since it is only there because the map ends, is
 *   marked in {@link MarkedRings.cuts}.
 * - **A border at the edge of the map** stays one. So do the edges at 180
 *   degrees of an area that a file has cut there already.
 * - **At a circle**, parts are led along the circle, with a position each
 *   degree. An area around all of it becomes the circle. Longitudes go on past
 *   180 degrees, and are near those of its middle. A ring around a pole that is
 *   on the map stays as it is, and ends a turn from where it began. What is the
 *   outline, and its direction, is as on the map: around the south pole, that of
 *   an area in the north can be the ring that was its hole.
 *
 * For a map that repeats the world, a shape does not have to be cut: see
 * {@link unwrapRings} and {@link aroundPoles}.
 *
 * @param area - The area. Its first ring is the outline, and the others are
 * holes in it. Each position is the short way from the one before it, as with
 * {@link unwrapRings}. The last position of a ring can be its first one again.
 * @param edge - Where to cut it. Without it, at 180 degrees.
 * @returns The areas. If they are cut at a meridian, their longitudes are
 * between both ends of the map, such as from -180 to 180. Nothing if no part of
 * the area is on the map, or if the outline has no area.
 * @throws RangeError if the longitude of a meridian is not finite, the center
 * of a circle is not on the earth, or its radius is not between 0 and 180.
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
  return edge.type === "circle" ? cutAtCircle(area, edge) : cutAtMeridian(area, edge);
}
