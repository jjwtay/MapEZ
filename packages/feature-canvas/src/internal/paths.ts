import type { FeatureGeometry, GeometryPosition } from "@mapez/client-core";
import type { ContainerPoint } from "@mapez/mapi";
import type { PixelBox } from "../types.js";

/** The pixels of a line or a ring, one after the other: x, y, x, y. It is fast for many of them. */
export type Path = readonly number[];

export type Kind = "points" | "lines" | "areas";

export const KINDS: Readonly<Record<FeatureGeometry["type"], Kind>> = {
  Point: "points",
  MultiPoint: "points",
  LineString: "lines",
  MultiLineString: "lines",
  Polygon: "areas",
  MultiPolygon: "areas",
};

/** The lines or rings of a shape, or its points as one line. */
export function linesOf(geometry: FeatureGeometry): readonly (readonly GeometryPosition[])[] {
  switch (geometry.type) {
    case "Point":
      return [[geometry.coordinates]];
    case "MultiPoint":
    case "LineString":
      return [geometry.coordinates];
    case "MultiLineString":
    case "Polygon":
      return geometry.coordinates;
    default:
      return geometry.coordinates.flat();
  }
}

/** Corners that are closer to each other than this cannot be told apart. */
const CLOSE = 0.5;

/**
 * The pixels of a line.
 *
 * @param isWhole - Whether to go on after a place that the map cannot show, as for an area. A line has a
 * gap there.
 * @returns The line, or its parts.
 */
export function pathsOf(
  line: readonly GeometryPosition[],
  toPixel: (position: GeometryPosition) => ContainerPoint,
  kind: Kind,
): readonly Path[] {
  const paths: number[][] = [];
  let path: number[] = [];
  /** The last corner, if it was too close to the one before. */
  let skipped: ContainerPoint | undefined;
  let last: ContainerPoint | undefined;
  const finish = (): void => {
    if (skipped) {
      path.push(skipped.x, skipped.y);
    }
    if (path.length > (kind === "points" ? 0 : 2)) {
      paths.push(path);
    }
    path = [];
    skipped = undefined;
    last = undefined;
  };
  for (const position of line) {
    const pixel = toPixel(position);
    const { x, y } = pixel;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      if (kind === "lines") {
        finish();
      }
    } else if (
      kind !== "points" &&
      last &&
      Math.abs(x - last.x) < CLOSE &&
      Math.abs(y - last.y) < CLOSE
    ) {
      skipped = pixel;
    } else {
      path.push(x, y);
      last = pixel;
      skipped = undefined;
    }
  }
  finish();
  return paths;
}

/** The smallest box around some paths. */
export function boxAround(paths: readonly Path[]): PixelBox {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const path of paths) {
    for (let index = 0; index < path.length; index += 2) {
      const x = path[index] ?? 0;
      const y = path[index + 1] ?? 0;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return [left, top, right, bottom];
}

/** Whether two boxes have something in common when the first one is larger by a margin. */
export const isTouching = (
  [left, top, right, bottom]: PixelBox,
  [otherLeft, otherTop, otherRight, otherBottom]: PixelBox,
  margin: number,
): boolean =>
  left - margin <= otherRight &&
  right + margin >= otherLeft &&
  top - margin <= otherBottom &&
  bottom + margin >= otherTop;

export const isWithin = (
  [left, top, right, bottom]: PixelBox,
  [otherLeft, otherTop, otherRight, otherBottom]: PixelBox,
): boolean => left >= otherLeft && right <= otherRight && top >= otherTop && bottom <= otherBottom;

/** The four edges of a box: which coordinate it is about, where it is, and the side to keep. */
const edgesOf = ([left, top, right, bottom]: PixelBox): readonly (readonly [
  axis: 0 | 1,
  limit: number,
  side: 1 | -1,
])[] => [
  [0, left, 1],
  [0, right, -1],
  [1, top, 1],
  [1, bottom, -1],
];

/** Cuts a ring at a box. It runs along the edges of the box then. */
export function cutRing(ring: Path, box: PixelBox): Path {
  return edgesOf(box).reduce<Path>((path, [axis, limit, side]) => {
    const cut: number[] = [];
    for (let index = 0; index < path.length; index += 2) {
      const from = [path.at(index - 2) ?? 0, path.at(index - 1) ?? 0] as const;
      const to = [path[index] ?? 0, path[index + 1] ?? 0] as const;
      const isFromIn = (from[axis] - limit) * side >= 0;
      const isToIn = (to[axis] - limit) * side >= 0;
      if (isFromIn !== isToIn) {
        const part = (limit - from[axis]) / (to[axis] - from[axis]);
        cut.push(from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part);
      }
      if (isToIn) {
        cut.push(...to);
      }
    }
    return cut;
  }, ring);
}

/** Cuts a line at a box, into the parts that are in it. */
export function cutLine(line: Path, box: PixelBox): readonly Path[] {
  const parts: number[][] = [];
  const edges = edgesOf(box);
  let isOpen = false;
  for (let index = 2; index < line.length; index += 2) {
    const from = [line[index - 2] ?? 0, line[index - 1] ?? 0] as const;
    const to = [line[index] ?? 0, line[index + 1] ?? 0] as const;
    // Where the line comes in and leaves, as parts of its way.
    let [start, end] = [0, 1];
    for (const [axis, limit, side] of edges) {
      const before = (from[axis] - limit) * side;
      const after = (to[axis] - limit) * side;
      if (before < 0 && after < 0) {
        end = -1;
      } else if (before < 0) {
        start = Math.max(start, before / (before - after));
      } else if (after < 0) {
        end = Math.min(end, before / (before - after));
      }
    }
    if (start > end) {
      isOpen = false;
      continue;
    }
    const at = (part: number): readonly [number, number] => [
      from[0] + (to[0] - from[0]) * part,
      from[1] + (to[1] - from[1]) * part,
    ];
    if (!isOpen) {
      parts.push([...at(start)]);
    }
    parts.at(-1)?.push(...at(end));
    isOpen = end === 1;
  }
  return parts;
}
