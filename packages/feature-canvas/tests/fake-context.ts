import type { FeatureContext } from "../src/index.js";

/** What was painted, in the pixels of the canvas. */
export interface Painted {
  readonly kind: "fill" | "stroke" | "picture";
  /** The color, or the address of a picture. */
  readonly with: string;
  /** The corners of each part. A circle has those of the square around it. */
  readonly parts: readonly (readonly (readonly number[])[])[];
  readonly alpha: number;
  readonly width: number;
  readonly dash: readonly number[];
  readonly rule: string | undefined;
  /** How many of the parts go back to their first corner. */
  readonly closed: number;
  readonly join: CanvasLineJoin;
  readonly cap: CanvasLineCap;
}

const SQUARE = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

const rounded = (value: number): number => Math.round(value * 1000) / 1000 + 0;

/** Stands in for the context of a canvas, which Node.js does not have. */
export class FakeContext implements FeatureContext {
  readonly painted: Painted[] = [];
  fillStyle = "black";
  strokeStyle = "black";
  lineWidth = 1;
  globalAlpha = 1;
  lineJoin: CanvasLineJoin = "miter";
  lineCap: CanvasLineCap = "butt";
  #dash: readonly number[] = [];
  #at = { x: 0, y: 0, angle: 0 };
  #parts: (readonly number[])[][] = [];
  #closed = 0;
  readonly #saved: (() => void)[] = [];

  #placed(x: number, y: number): readonly number[] {
    const { x: left, y: top, angle } = this.#at;
    return [
      rounded(left + x * Math.cos(angle) - y * Math.sin(angle)),
      rounded(top + x * Math.sin(angle) + y * Math.cos(angle)),
    ];
  }

  save(): void {
    const { fillStyle, strokeStyle, lineWidth, globalAlpha, lineJoin, lineCap } = this;
    const state = { fillStyle, strokeStyle, lineWidth, globalAlpha, lineJoin, lineCap };
    const dash = this.#dash;
    const at = { ...this.#at };
    this.#saved.push(() => {
      Object.assign(this, state);
      this.#dash = dash;
      this.#at = at;
    });
  }

  restore(): void {
    this.#saved.pop()?.();
  }

  translate(x: number, y: number): void {
    const [left = 0, top = 0] = this.#placed(x, y);
    this.#at = { ...this.#at, x: left, y: top };
  }

  rotate(angle: number): void {
    this.#at.angle += angle;
  }

  setLineDash(dash: readonly number[]): void {
    this.#dash = dash;
  }

  beginPath(): void {
    this.#parts = [];
    this.#closed = 0;
  }

  moveTo(x: number, y: number): void {
    this.#parts.push([this.#placed(x, y)]);
  }

  lineTo(x: number, y: number): void {
    this.#parts.at(-1)?.push(this.#placed(x, y));
  }

  closePath(): void {
    this.#closed += 1;
  }

  ellipse(x: number, y: number, width: number, height: number): void {
    this.#parts.push(
      SQUARE.map(([right, down]) => this.#placed(x + right * width, y + down * height)),
    );
  }

  #paint(kind: Painted["kind"], color: string, rule?: string): void {
    this.painted.push({
      kind,
      with: color,
      parts: this.#parts,
      alpha: this.globalAlpha,
      width: this.lineWidth,
      dash: this.#dash,
      rule,
      closed: this.#closed,
      join: this.lineJoin,
      cap: this.lineCap,
    });
  }

  fill(rule?: string | object): void {
    this.#paint("fill", this.fillStyle, String(rule));
  }

  stroke(): void {
    this.#paint("stroke", this.strokeStyle);
  }

  drawImage(image: object, x = 0, y = 0, w = 0, h = 0): void {
    this.#parts = [
      [
        this.#placed(x, y),
        this.#placed(x + w, y),
        this.#placed(x + w, y + h),
        this.#placed(x, y + h),
      ],
    ];
    this.#paint("picture", "src" in image ? String(image.src) : "bitmap");
  }
}
