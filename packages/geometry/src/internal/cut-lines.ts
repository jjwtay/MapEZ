import type { CircleEdge, MapEdge, MeridianEdge, RingArrays, Rings } from "../types.js";
import { Circle } from "./circle.js";
import type { Position } from "./open-ring.js";
import { eastOf, inFirstStrip, isEdge, snapped, splitEdge, stripOf } from "./strips.js";
import { startOf } from "./turns.js";
import { unwrapRings } from "./unwrap.js";

function cutAtMeridian(lines: Rings, edge: MeridianEdge): RingArrays {
  const east = eastOf(edge);
  const positions = unwrapRings(lines);
  const lngLats: number[] = [];
  const ringEnds: number[] = [];
  const positionAt = (i: number): readonly [number, number] => [
    snapped(positions[2 * i] ?? 0, east),
    positions[2 * i + 1] ?? 0,
  ];

  for (let line = 0; line < lines.ringEnds.length; line += 1) {
    const [start, end] = [startOf(lines.ringEnds, line), lines.ringEnds[line] ?? 0];
    if (end - start < 2) {
      continue;
    }
    /** The copy of the world where a line goes on that begins at the edge of the map. */
    const firstStrip = (): number => {
      const [lng] = positionAt(start);
      for (let i = start + 1; i < end; i += 1) {
        const [next] = positionAt(i);
        if (next !== lng) {
          return stripOf(lng, east) + (next > lng ? 1 : 0);
        }
      }
      // All of it is at the edge, so it stays on its side.
      return stripOf(lng, east) + (lng < east ? 1 : 0);
    };
    let strip: number | undefined;
    for (let i = start; i + 1 < end; i += 1) {
      splitEdge(positionAt(i), positionAt(i + 1), east, (fromLng, fromLat, toLng, toLat) => {
        const isAlong = fromLng === toLng && isEdge(fromLng, east);
        const own = isAlong ? (strip ?? firstStrip()) : stripOf((fromLng + toLng) / 2, east);
        if (own !== strip) {
          if (strip !== undefined) {
            ringEnds.push(lngLats.length / 2);
          }
          strip = own;
          lngLats.push(inFirstStrip(fromLng, own, east), fromLat);
        }
        lngLats.push(inFirstStrip(toLng, own, east), toLat);
      });
    }
    ringEnds.push(lngLats.length / 2);
  }
  return { lngLats: Float64Array.from(lngLats), ringEnds: Uint32Array.from(ringEnds) };
}

function cutAtCircle(lines: Rings, edge: CircleEdge): RingArrays {
  const circle = new Circle(edge);
  const unwrapped = unwrapRings(lines);
  const lngLats: number[] = [];
  const ringEnds: number[] = [];
  for (let line = 0; line < lines.ringEnds.length; line += 1) {
    const start = startOf(lines.ringEnds, line);
    const length = Math.max(0, (lines.ringEnds[line] ?? 0) - start);
    const positions = Array.from({ length }, (_, i): Position => [
      unwrapped[2 * (start + i)] ?? 0,
      unwrapped[2 * (start + i) + 1] ?? 0,
    ]);
    const { chains, isWhole } = circle.partsOf(positions);
    for (const part of isWhole ? [positions] : chains) {
      if (part.length > 1) {
        const { by } = circle.shiftOf(part);
        for (const [lng, lat] of part) {
          lngLats.push(lng + by, lat);
        }
        ringEnds.push(lngLats.length / 2);
      }
    }
  }
  return { lngLats: Float64Array.from(lngLats), ringEnds: Uint32Array.from(ringEnds) };
}

/**
 * Cuts lines where a map ends, such as for GeoJSON, which wants no line across
 * 180 degrees (RFC 7946). Each position is the short way from the one before
 * it, as with {@link unwrapRings}.
 *
 * With the rings of an area, it gives the outline of what {@link cutArea}
 * gives, without the way along the edge of the map.
 *
 * @param lines - The lines. Each ring is one.
 * @param edge - Where to cut them. Without it, at 180 degrees.
 * @returns The lines. If they are cut at a meridian, their longitudes are
 * between both ends of the map, such as from -180 to 180. At a circle, they go
 * on past 180 degrees, and are near those of its middle. Lines with less than
 * two positions are left out.
 * @throws RangeError if the longitude of a meridian is not finite, the center
 * of a circle is not on the earth, or its radius is not between 0 and 180.
 *
 * @example
 * ```ts
 * cutLines({ lngLats: [170, 0, -170, 10], ringEnds: [2] });
 * // Two lines: 170, 0 to 180, 5 and -180, 5 to -170, 10
 * ```
 */
export function cutLines(
  lines: Rings,
  edge: MapEdge = { type: "meridian", longitude: 180 },
): RingArrays {
  return edge.type === "circle" ? cutAtCircle(lines, edge) : cutAtMeridian(lines, edge);
}
