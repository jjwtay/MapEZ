import { doubleArea, type Position } from "./open-ring.js";

/** A closed ring on the map, with a mark for each position where the edge to the next one is no border. */
export interface ClosedRing {
  readonly positions: readonly Position[];
  readonly cuts: readonly boolean[];
}

/** Collects the positions of a ring. */
export class RingWriter {
  readonly #positions: Position[] = [];
  readonly #cuts: boolean[] = [];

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

  /** Closes the ring. It gives nothing if the ring has no area. */
  close(): ClosedRing | undefined {
    const [first, last] = [this.#positions[0], this.#positions.at(-1)];
    if (first === undefined || this.#positions.length < 3 || doubleArea(this.#positions) === 0) {
      return undefined;
    }
    if (last?.[0] === first[0] && last[1] === first[1]) {
      this.#cuts[this.#cuts.length - 1] = false;
    } else {
      this.#positions.push(first);
      this.#cuts.push(false);
    }
    return { positions: this.#positions, cuts: this.#cuts };
  }
}
