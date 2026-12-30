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

const RADIANS = Math.PI / 180;

/** The degrees between two places on the earth. */
export function distance([aLng, aLat]: Position, [bLng, bLat]: Position): number {
  const [x, y] = onDisc([aLng, aLat], [bLng, bLat]);
  return Math.hypot(x, y);
}

/** Where a place is on a map with `center` in its middle, in degrees from there. */
export function onDisc([lng0, lat0]: Position, [lng, lat]: Position): readonly [number, number] {
  const [sin0, cos0] = [Math.sin(lat0 * RADIANS), Math.cos(lat0 * RADIANS)];
  const [sin, cos] = [Math.sin(lat * RADIANS), Math.cos(lat * RADIANS)];
  const [sinLng, cosLng] = [Math.sin((lng - lng0) * RADIANS), Math.cos((lng - lng0) * RADIANS)];
  const [x, y, z] = [
    cos * sinLng,
    cos0 * sin - sin0 * cos * cosLng,
    sin0 * sin + cos0 * cos * cosLng,
  ];
  const beside = Math.hypot(x, y);
  const angle = Math.atan2(beside, z) / RADIANS;
  return beside === 0 ? [0, 0] : [(x / beside) * angle, (y / beside) * angle];
}

/** The place that is `radius` degrees from another one, `angle` degrees from its east to its north. */
export function onCircle([lng0, lat0]: Position, radius: number, angle: number): Position {
  const [sin0, cos0] = [Math.sin(lat0 * RADIANS), Math.cos(lat0 * RADIANS)];
  const [x, y, z] = [
    Math.sin(radius * RADIANS) * Math.cos(angle * RADIANS),
    Math.sin(radius * RADIANS) * Math.sin(angle * RADIANS),
    Math.cos(radius * RADIANS),
  ];
  const along = cos0 * z - sin0 * y;
  return [
    lng0 + Math.atan2(x, along) / RADIANS,
    Math.atan2(sin0 * z + cos0 * y, Math.hypot(x, along)) / RADIANS,
  ];
}

/** The rings of an area on a map with `center` in its middle. Its edges are straight in degrees. */
export function discOf(area: Rings, center: Position): Rings {
  return ringsOf(
    ...positionsOf(area).map((ring) =>
      ring.flatMap(([lng, lat], i) => {
        const [toLng, toLat] = ring[i + 1] ?? [lng, lat];
        const steps = Math.max(1, Math.ceil(Math.hypot(toLng - lng, toLat - lat)));
        return Array.from({ length: steps }, (_, step) =>
          onDisc(center, [
            lng + ((toLng - lng) * step) / steps,
            lat + ((toLat - lat) * step) / steps,
          ]),
        );
      }),
    ),
  );
}

/** Tells whether places of {@link onDisc} are in rings of {@link discOf}, with the rule "evenodd". */
export function onDiscTester(disc: Rings): (place: Position) => boolean {
  const edges = positionsOf(disc).flatMap((ring) =>
    ring.map(([ax, ay], i) => {
      const [bx, by] = ring[i + 1] ?? ring[0] ?? [ax, ay];
      return { ax, ay, bx, by };
    }),
  );
  return ([px, py]) => {
    let isInside = false;
    for (const { ax, ay, bx, by } of edges) {
      if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) {
        isInside = !isInside;
      }
    }
    return isInside;
  };
}

/** Numbers that are the same each time. */
export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}
