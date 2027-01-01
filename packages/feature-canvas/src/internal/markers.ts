import type { FeatureStyle } from "@mapez/client-core";
import type { FeatureContext } from "../types.js";

const DEFAULT_SIZE = 10;

export function sizeOf({ size = DEFAULT_SIZE }: FeatureStyle): readonly [number, number] {
  return typeof size === "number" ? [size, size] : size;
}

const radiansOf = (degrees: number): number => (degrees * Math.PI) / 180;

/** The corners of each line of a shape, for a symbol that is two pixels wide and high. */
type Corners = readonly (readonly (readonly [number, number])[])[];

const SHAPES: Readonly<Record<Exclude<FeatureStyle["shape"], "circle" | undefined>, Corners>> = {
  square: [
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  ],
  diamond: [
    [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ],
  ],
  triangle: [
    [
      [0, -1],
      [1, 1],
      [-1, 1],
    ],
  ],
  cross: [
    [
      [-1, 0],
      [1, 0],
    ],
    [
      [0, -1],
      [0, 1],
    ],
  ],
  x: [
    [
      [-1, -1],
      [1, 1],
    ],
    [
      [1, -1],
      [-1, 1],
    ],
  ],
};

const isOnlyLines = ({ shape }: FeatureStyle): boolean => shape === "cross" || shape === "x";

/** The color of the lines of a symbol. */
export const strokeOf = (style: FeatureStyle): string | undefined =>
  style.stroke ?? (isOnlyLines(style) ? style.fill : undefined);

/** Draws a symbol, or a picture in its place. */
export function drawMarker(
  context: FeatureContext,
  [x, y]: readonly [number, number],
  style: FeatureStyle,
  picture: CanvasImageSource | undefined,
): void {
  const { angle = 0, offset = [0, 0], shape = "circle", fill } = style;
  const [width, height] = sizeOf(style);
  context.save();
  context.translate(x + offset[0], y + offset[1]);
  context.rotate(radiansOf(angle));
  if (picture) {
    context.drawImage(picture, -width / 2, -height / 2, width, height);
    context.restore();
    return;
  }
  context.beginPath();
  if (shape === "circle") {
    context.ellipse(0, 0, width / 2, height / 2, 0, 0, Math.PI * 2);
  } else {
    for (const corners of SHAPES[shape]) {
      for (const [index, [right, down]] of corners.entries()) {
        const at = [(right * width) / 2, (down * height) / 2] as const;
        if (index === 0) {
          context.moveTo(...at);
        } else {
          context.lineTo(...at);
        }
      }
      if (!isOnlyLines(style)) {
        context.closePath();
      }
    }
  }
  if (fill !== undefined && !isOnlyLines(style)) {
    context.fill();
  }
  if (strokeOf(style) !== undefined) {
    context.stroke();
  }
  context.restore();
}

/** How far a symbol goes from its point at most. */
export function reachOf(style: FeatureStyle): number {
  const { angle = 0, offset = [0, 0] } = style;
  const longest = Math.max(...sizeOf(style)) / 2;
  return longest * (angle === 0 ? 1 : Math.SQRT2) + Math.max(...offset.map(Math.abs));
}

/** Whether a symbol is at a place, which is given from its point. */
export function isOnMarker(
  [right, down]: readonly [number, number],
  style: FeatureStyle,
  tolerance: number,
): boolean {
  const { angle = 0, offset = [0, 0], shape = "circle", picture } = style;
  const turn = radiansOf(-angle);
  const dx = right - offset[0];
  const dy = down - offset[1];
  const [width, height] = sizeOf(style);
  const x = Math.abs(dx * Math.cos(turn) - dy * Math.sin(turn)) / (width / 2 + tolerance);
  const y = (dx * Math.sin(turn) + dy * Math.cos(turn)) / (height / 2 + tolerance);
  if (x > 1 || Math.abs(y) > 1) {
    return false;
  }
  // A cross or a picture has gaps that nobody wants to miss.
  const form = picture === undefined ? shape : "square";
  switch (form) {
    case "circle":
      return x * x + y * y <= 1;
    case "diamond":
      return x + Math.abs(y) <= 1;
    case "triangle":
      return x <= (y + 1) / 2;
    default:
      return true;
  }
}
