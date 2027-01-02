import type { FeatureGeometry, GeometryPosition } from "@mapez/client-core";
import type { ContainerPoint } from "@mapez/mapi";
import type { LineProjector, PixelBox, PixelPath as Path } from "../types.js";

export type { Path };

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
function linesOf(geometry: FeatureGeometry): readonly (readonly GeometryPosition[])[] {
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

/** A path without the corners that are at the same pixel as the one before. It keeps its last one. */
export function thinned(path: Path): Path {
  const kept: number[] = [];
  let [lastX, lastY] = [Number.NaN, Number.NaN];
  for (let index = 0; index < path.length; index += 2) {
    const x = path[index] ?? 0;
    const y = path[index + 1] ?? 0;
    const isClose = Math.abs(x - lastX) < CLOSE && Math.abs(y - lastY) < CLOSE;
    if (!isClose || index === path.length - 2) {
      kept.push(x, y);
    }
    if (!isClose) {
      [lastX, lastY] = [x, y];
    }
  }
  return kept;
}

/** Whether a path has more than one corner. */
const isLine = ({ length }: Path): boolean => length > 2;

/** What there is to draw of some paths. */
const seen = (paths: readonly Path[]): readonly Path[] => paths.map(thinned).filter(isLine);

/** A ring as a line that ends where it starts. */
const closed = (ring: Path): Path => [...ring, ...ring.slice(0, 2)];

/** Gives the pixels of lines by those of their places. */
export function projectorOf(
  toPixel: (position: GeometryPosition) => ContainerPoint,
): LineProjector {
  /** The places that the map can show, in parts where there is one that it cannot. */
  const partsOf = (line: readonly GeometryPosition[]): readonly Path[] => {
    const parts: number[][] = [[]];
    for (const position of line) {
      const { x, y } = toPixel(position);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        parts.at(-1)?.push(x, y);
      } else {
        parts.push([]);
      }
    }
    return parts;
  };
  const allOf = (line: readonly GeometryPosition[]): Path => partsOf(line).flat();
  return { pointsOf: allOf, linesOf: partsOf, areasOf: (ring) => ({ rings: [allOf(ring)] }) };
}

/** A shape in pixels. */
export interface Shape {
  readonly paths: readonly Path[];
  /** The edge of areas, where that is not all of the paths. */
  readonly edges: readonly Path[] | undefined;
}

/** The pixels of a shape, as far as there is something to see. */
export function shapeOf(geometry: FeatureGeometry, kind: Kind, projector: LineProjector): Shape {
  const lines = linesOf(geometry);
  switch (kind) {
    case "points":
      return { paths: lines.map((line) => projector.pointsOf(line)), edges: undefined };
    case "lines":
      return { paths: seen(lines.flatMap((line) => projector.linesOf(line))), edges: undefined };
    default: {
      const areas = lines.map((line) => projector.areasOf(line));
      return {
        paths: seen(areas.flatMap(({ rings }) => rings)),
        edges: areas.some(({ edges }) => edges)
          ? seen(areas.flatMap(({ rings, edges }) => edges ?? rings.map(closed)))
          : undefined,
      };
    }
  }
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
