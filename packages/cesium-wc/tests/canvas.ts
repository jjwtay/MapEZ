import { afterEach, beforeEach, vi } from "vitest";

/** What was painted: its color, and the corners of its parts. A symbol has only its middle. */
export interface Painted {
  readonly kind: "fill" | "stroke";
  readonly color: string;
  readonly parts: readonly (readonly (readonly [x: number, y: number])[])[];
}

/** What is on the canvas since it was last cleared. */
export const painted: Painted[] = [];
/** How long a `fill` takes, in milliseconds. */
export const speed = { fill: 0 };
/** The pixels of the screen for one of the page, in each drawing. */
export const scales: number[] = [];

const nothing = (): void => {};

let now = 0;
/** Lets time go by for what measures it, as when something is slow. */
export const pass = (ms: number): void => {
  now += ms;
};

/** Stands in for the canvas that jsdom does not have, in each test of a file. */
export function useCanvas(): void {
  beforeEach(() => {
    painted.length = 0;
    scales.length = 0;
    speed.fill = 0;
    now = 0;
    let parts: [number, number][][] = [];
    let at: [number, number] = [0, 0];
    const context = {
      fillStyle: "",
      strokeStyle: "",
      save: nothing,
      restore: nothing,
      rotate: nothing,
      closePath: nothing,
      setLineDash: nothing,
      setTransform: (scale: number) => scales.push(scale),
      clearRect() {
        painted.length = 0;
      },
      translate(x: number, y: number) {
        at = [x, y];
      },
      beginPath() {
        parts = [];
      },
      ellipse() {
        parts.push([at]);
      },
      moveTo(x: number, y: number) {
        parts.push([[x, y]]);
      },
      lineTo(x: number, y: number) {
        parts.at(-1)?.push([x, y]);
      },
      fill() {
        pass(speed.fill);
        painted.push({ kind: "fill", color: this.fillStyle, parts });
      },
      stroke() {
        painted.push({ kind: "stroke", color: this.strokeStyle, parts });
      },
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    vi.stubGlobal("devicePixelRatio", 1);
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** Lets time go by, along with the answers of a server. */
export const wait = (ms = 250) => vi.advanceTimersByTimeAsync(ms);

/** The middle of each symbol, in whole pixels. */
export const symbols = (): readonly string[] =>
  painted
    .filter(({ kind }) => kind === "fill")
    .flatMap(({ color, parts }) =>
      parts.flatMap(([[x, y] = [0, 0]]) => `${color} ${Math.round(x)},${Math.round(y)}`),
    );
