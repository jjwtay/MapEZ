import { type FeatureStyle, PLAIN_STYLE, type ShapeFeature } from "@mapez/client-core";
import type { ContainerPoint } from "@mapez/mapi";
import type {
  DrawOptions,
  FeatureCanvasOptions,
  FeatureContext,
  LineProjector,
  PixelBox,
} from "../types.js";
import { drawMarker, isOnMarker, reachOf, strokeOf } from "./markers.js";
import {
  boxAround,
  cutLine,
  cutRing,
  isTouching,
  isWithin,
  type Kind,
  KINDS,
  type Path,
  projectorOf,
  type Shape,
  shapeOf,
} from "./paths.js";
import { Pictures } from "./pictures.js";

/** What was drawn of a feature, in pixels. */
interface Drawn<F> extends Shape {
  readonly feature: F;
  readonly kind: Kind;
  readonly style: FeatureStyle;
  readonly box: PixelBox;
  /** How far it goes beyond its box. */
  readonly reach: number;
}

const widthOf = ({ width = 1 }: FeatureStyle): number => width;

/** Whether there is something to draw. */
const isSeen = ({ stroke, fill, picture }: FeatureStyle, kind: Kind): boolean =>
  stroke !== undefined ||
  (kind !== "lines" && fill !== undefined) ||
  (kind === "points" && picture !== undefined);

/** How far what is drawn goes beyond its corners. */
function beyond(style: FeatureStyle, kind: Kind): number {
  const stroke = kind === "points" ? strokeOf(style) : style.stroke;
  return (stroke === undefined ? 0 : widthOf(style) / 2) + (kind === "points" ? reachOf(style) : 0);
}

// Where it is --------------------------------------------------------------

/** Lets a shape go on for as much again as there is to see, so that no cut is seen. */
const largerBox = ([left, top, right, bottom]: PixelBox): PixelBox => {
  const width = right - left;
  const height = bottom - top;
  return [left - width, top - height, right + width, bottom + height];
};

/**
 * Cuts what goes far beyond the canvas. Browsers are slow and not exact with such shapes.
 *
 * @param reach - How far a symbol goes around its point.
 */
function cut({ paths, edges }: Shape, kind: Kind, box: PixelBox, reach: number): Shape {
  const cutLines = (lines: readonly Path[]): readonly Path[] =>
    lines.flatMap((line) => cutLine(line, box));
  switch (kind) {
    case "points":
      return {
        paths: [
          [...pointsIn(paths)].filter(([x, y]) => isTouching(box, [x, y, x, y], reach)).flat(),
        ],
        edges,
      };
    case "lines":
      return { paths: cutLines(paths), edges };
    default:
      return {
        paths: paths.map((path) => cutRing(path, box)).filter(({ length }) => length > 0),
        edges: edges && cutLines(edges),
      };
  }
}

/** Whether a place is in an area, by how many of its edges there are to the right of it. */
function isInside(paths: readonly Path[], { x, y }: ContainerPoint): boolean {
  let result = false;
  for (const path of paths) {
    for (let index = 0; index < path.length; index += 2) {
      const x1 = path.at(index - 2) ?? 0;
      const y1 = path.at(index - 1) ?? 0;
      const x2 = path[index] ?? 0;
      const y2 = path[index + 1] ?? 0;
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) {
        result = !result;
      }
    }
  }
  return result;
}

/** Whether a place is at most so far from one of some lines. */
function isNear(
  paths: readonly Path[],
  { x, y }: ContainerPoint,
  distance: number,
  isClosed: boolean,
): boolean {
  return paths.some((path) => {
    for (let index = isClosed ? 0 : 2; index < path.length; index += 2) {
      const x1 = path.at(index - 2) ?? 0;
      const y1 = path.at(index - 1) ?? 0;
      const dx = (path[index] ?? 0) - x1;
      const dy = (path[index + 1] ?? 0) - y1;
      const length = dx * dx + dy * dy;
      const part = length === 0 ? 0 : ((x - x1) * dx + (y - y1) * dy) / length;
      const closest = Math.max(0, Math.min(1, part));
      if (Math.hypot(x1 + dx * closest - x, y1 + dy * closest - y) <= distance) {
        return true;
      }
    }
    return false;
  });
}

/** The pixels of points, each by itself. */
function* pointsIn(paths: readonly Path[]): Generator<readonly [number, number]> {
  for (const path of paths) {
    for (let index = 0; index < path.length; index += 2) {
      yield [path[index] ?? 0, path[index + 1] ?? 0];
    }
  }
}

function isAt<F>(
  { kind, paths, edges, style, box, reach }: Drawn<F>,
  point: ContainerPoint,
  tolerance: number,
): boolean {
  const { x, y } = point;
  if (!isTouching(box, [x, y, x, y], reach + tolerance)) {
    return false;
  }
  const hasEdge = style.stroke !== undefined && style.picture === undefined;
  const edge = hasEdge ? widthOf(style) / 2 : 0;
  if (kind === "points") {
    return [...pointsIn(paths)].some(([left, top]) =>
      isOnMarker([x - left, y - top], style, edge + tolerance),
    );
  }
  if (kind === "lines") {
    return isNear(paths, point, edge + tolerance, false);
  }
  const isAtEdge = (distance: number): boolean =>
    isNear(edges ?? paths, point, distance, edges === undefined);
  return style.fill === undefined
    ? isAtEdge(edge + tolerance)
    : isInside(paths, point) || (edge > 0 && isAtEdge(edge));
}

/** Gives the pixels of each world that the canvas shows. */
function projectorsFor({
  mapi,
  turns = [0],
}: Pick<DrawOptions, "mapi" | "turns">): readonly LineProjector[] {
  return "linesOf" in mapi
    ? [mapi]
    : turns.map((turn) =>
        projectorOf(([lng, lat]) => mapi.latLngAltToContainerPoint({ lat, lng: lng + 360 * turn })),
      );
}

const addPath = (context: FeatureContext, path: Path, isClosed: boolean): void => {
  context.moveTo(path[0] ?? 0, path[1] ?? 0);
  for (let index = 2; index < path.length; index += 2) {
    context.lineTo(path[index] ?? 0, path[index + 1] ?? 0);
  }
  if (isClosed) {
    context.closePath();
  }
};

// The canvas ---------------------------------------------------------------

/**
 * Draws points, lines and areas on a canvas, and knows which of them is where.
 *
 * It has no canvas of its own, so it works with any map that has a `Mapi`, and in a web worker.
 *
 * @typeParam F - The features.
 *
 * @example
 * ```ts
 * import { FeatureCanvas } from "@mapez/feature-canvas";
 * import { LeafletMapi } from "@mapez/mapi-leaflet";
 *
 * const features = new FeatureCanvas();
 * features.draw(canvas.getContext("2d")!, roads, {
 *   mapi: new LeafletMapi(map),
 *   area: [0, 0, canvas.width, canvas.height],
 *   styleOf: ({ properties }) => ({ stroke: properties.lanes > 2 ? "red" : "gray", width: 3 }),
 * });
 * const [topmost] = features.featuresAt({ x: 120, y: 80 });
 * ```
 */
export class FeatureCanvas<F extends ShapeFeature = ShapeFeature> {
  readonly #pictures: Pictures;
  /** The topmost is the last one. */
  #drawn: readonly Drawn<F>[] = [];

  /**
   * @param options - Whom to tell when there is something new to draw.
   */
  constructor({ onChange }: FeatureCanvasOptions = {}) {
    this.#pictures = new Pictures(() => onChange?.());
  }

  /**
   * Draws features, the last one on top. It does not clear the canvas.
   *
   * @param context - What to draw with. It should be scaled, so that one unit is one pixel of the `mapi`.
   * Its state is put back afterwards.
   * @param features - The features.
   * @param options - Where and how to draw them.
   */
  draw(
    context: FeatureContext,
    features: readonly F[],
    { mapi, area, styleOf = () => PLAIN_STYLE, turns }: DrawOptions<F>,
  ): void {
    const limits = largerBox(area);
    const drawn: Drawn<F>[] = [];
    for (const projector of projectorsFor({ mapi, turns })) {
      for (const feature of features) {
        const style = styleOf(feature);
        const kind = KINDS[feature.geometry.type];
        if (!style || !isSeen(style, kind)) {
          continue;
        }
        const whole = shapeOf(feature.geometry, kind, projector);
        const box = boxAround(whole.paths);
        const reach = beyond(style, kind);
        if (isTouching(box, area, reach)) {
          const shape = isWithin(box, limits) ? whole : cut(whole, kind, limits, reach);
          drawn.push({ feature, kind, style, box, reach, ...shape });
        }
      }
    }
    this.#drawn = drawn;
    context.save();
    context.lineJoin = "round";
    for (const one of drawn) {
      this.#paint(context, one);
    }
    context.restore();
  }

  #paint(context: FeatureContext, { kind, style, paths, edges }: Drawn<F>): void {
    const { fill, dash = [], opacity = 1, picture } = style;
    const stroke = kind === "points" ? strokeOf(style) : style.stroke;
    context.globalAlpha = opacity;
    if (fill !== undefined) {
      context.fillStyle = fill;
    }
    if (stroke !== undefined) {
      context.strokeStyle = stroke;
      context.lineWidth = widthOf(style);
      context.lineCap = dash.length > 0 ? "butt" : "round";
      context.setLineDash([...dash]);
    }
    if (kind === "points") {
      const image = picture === undefined ? false : this.#pictures.get(picture);
      // It is on its way, and would take the place of the symbol in a moment.
      if (image === undefined) {
        return;
      }
      for (const point of pointsIn(paths)) {
        drawMarker(context, point, style, image || undefined);
      }
      return;
    }
    context.beginPath();
    for (const path of paths) {
      addPath(context, path, kind === "areas");
    }
    if (kind === "areas" && fill !== undefined) {
      context.fill("evenodd");
    }
    if (stroke !== undefined) {
      if (edges) {
        context.beginPath();
        for (const edge of edges) {
          addPath(context, edge, false);
        }
      }
      context.stroke();
    }
  }

  /**
   * The features at a place of the last drawing. What is drawn counts, also when it is transparent: an
   * area has all that is in it if it has a `fill`, and else only its edge.
   *
   * @param point - The place, in the pixels of the `mapi`.
   * @param tolerance - How far from a point or a line it can be, in pixels. By default `3`.
   * @returns The features, the topmost first. An empty list is for none.
   */
  featuresAt(point: ContainerPoint, tolerance = 3): readonly F[] {
    const found = this.#drawn
      .filter((one) => isAt(one, point, tolerance))
      .map(({ feature }) => feature);
    found.reverse();
    // The world can be there more than once.
    return [...new Set(found)];
  }
}
