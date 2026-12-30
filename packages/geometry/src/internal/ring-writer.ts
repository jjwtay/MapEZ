import type { Position } from "./open-ring.js";
import { nearestTurn } from "./turns.js";

/** A closed ring on the map, with a mark for each position where the edge to the next one is no border. */
export interface ClosedRing {
  readonly positions: readonly Position[];
  readonly cuts: readonly boolean[];
}

/** Collects the positions of a ring. */
export class RingWriter {
  readonly #positions: Position[] = [];
  readonly #cuts: boolean[] = [];

  /** The last longitude, if there is one. */
  get last(): number | undefined {
    return this.#positions.at(-1)?.[0];
  }

  /** Adds a position. `isCut` is about the edge from there to the next one. */
  add(lng: number, lat: number, isCut: boolean): void {
    const last = this.#positions.at(-1);
    if (last?.[0] === lng && last[1] === lat) {
      this.#cuts.pop();
    } else {
      this.#positions.push([lng, lat]);
    }
    this.#cuts.push(isCut);
  }

  /**
   * Closes the ring. It gives nothing if the ring has less than three corners.
   *
   * @param goesOn - Whether a ring around the earth ends at a longitude that is a turn away from its first.
   */
  close(goesOn = false): ClosedRing | undefined {
    const [first, last] = [this.#positions[0], this.#positions.at(-1)];
    if (first === undefined || last === undefined || this.#positions.length < 3) {
      return undefined;
    }
    const again = goesOn ? nearestTurn(first[0], last[0]) : first[0];
    if (last[0] === again && last[1] === first[1]) {
      this.#cuts[this.#cuts.length - 1] = false;
    } else {
      this.#positions.push([again, first[1]]);
      this.#cuts.push(false);
    }
    return { positions: this.#positions, cuts: this.#cuts };
  }
}
