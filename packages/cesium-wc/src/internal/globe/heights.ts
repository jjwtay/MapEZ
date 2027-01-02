import { Cartographic, EllipsoidTerrainProvider, type Globe, Math as CesiumMath } from "cesium";
import { keyOf, type Line } from "./ground.js";

/** What is known of the corners of a line. */
interface Known {
  /** How high they are, or `NaN`. */
  readonly heights: Float64Array;
  /** When that was measured, or 0. */
  readonly rounds: Uint32Array;
}

const { toRadians } = CesiumMath;

const scratch = new Cartographic();

/**
 * How high the ground is at the corners of lines. To measure it is slow, so that is done for as many as
 * there is time for, and only once until CesiumJS has loaded other ground.
 */
export class Heights {
  readonly #globe: Globe;
  readonly #known = new WeakMap<object, Known>();
  #round = 1;
  /** How many milliseconds there are to measure, and how many that took. */
  #time = 0;
  #spent = 0;
  #isMissing = false;

  constructor(globe: Globe) {
    this.#globe = globe;
  }

  /** Whether the ground has no heights. */
  get isFlat(): boolean {
    return this.#globe.terrainProvider instanceof EllipsoidTerrainProvider;
  }

  /** Whether there was not enough time for all since the last {@link start}. */
  get isMissing(): boolean {
    return this.#isMissing;
  }

  /** How long it took to measure since the last {@link start}, in milliseconds. */
  get spent(): number {
    return this.#spent;
  }

  /** Measures all again, such as when there is more exact ground. Until then, it has the old ones. */
  renew(): void {
    this.#round += 1;
  }

  /** Begins a drawing that has so many milliseconds to measure. */
  start(time: number): void {
    this.#time = time;
    this.#spent = 0;
    this.#isMissing = false;
  }

  /** How high the ground is at a place now, if it is loaded there. */
  at(longitude: number, latitude: number): number | undefined {
    return this.#globe.getHeight(Cartographic.fromRadians(longitude, latitude, 0, scratch));
  }

  #of(line: Line): Known {
    const key = keyOf(line);
    const known = this.#known.get(key) ?? {
      heights: new Float64Array(line.length).fill(Number.NaN),
      rounds: new Uint32Array(line.length),
    };
    this.#known.set(key, known);
    return known;
  }

  /** How high the corners of a line were when they were last measured, or `NaN`. */
  lastOf(line: Line): Float64Array {
    return this.#of(line).heights;
  }

  /** Measures a corner of a line, if that is needed and there is time. */
  measure(line: Line, index: number): void {
    const { heights, rounds } = this.#of(line);
    const corner = line[index];
    if (!corner || rounds[index] === this.#round) {
      return;
    }
    if (this.#spent >= this.#time) {
      this.#isMissing = true;
      return;
    }
    const before = performance.now();
    const height = this.at(toRadians(corner[0]), toRadians(corner[1]));
    this.#spent += performance.now() - before;
    rounds[index] = this.#round;
    if (height !== undefined) {
      heights[index] = height;
    }
  }
}
