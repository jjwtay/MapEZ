/** Polygons in a few large arrays, since objects for each point would take many times the memory. */
import type { Area } from "../types.js";

/** Positions are kept as whole numbers of 1e-7 degrees, about a centimeter. */
const PER_DEGREE = 1e7;

export interface PolygonSet {
  readonly names: readonly string[];
  /** The colors of the areas that have their own. */
  readonly fills: Readonly<Record<number, string>>;
  readonly strokes: Readonly<Record<number, string>>;
  /** For each polygon, the index of its area. */
  readonly areas: Uint32Array;
  /** For each polygon, the number of rings up to its end. */
  readonly polygonEnds: Uint32Array;
  /** For each ring, the number of positions up to its end. */
  readonly ringEnds: Uint32Array;
  /** Longitude, latitude, longitude, latitude and so on, in 1e-7 degrees. */
  readonly positions: Int32Array;
}

interface Header extends Pick<PolygonSet, "names" | "fills" | "strokes"> {
  readonly polygons: number;
  readonly rings: number;
  readonly positions: number;
}

/** A list of numbers that grows without an object for each. */
class Growing<T extends Uint32Array | Int32Array> {
  #length = 0;
  #values: T;
  readonly #make: (length: number) => T;

  constructor(make: (length: number) => T) {
    this.#make = make;
    this.#values = make(1024);
  }

  push(value: number): void {
    if (this.#length === this.#values.length) {
      const larger = this.#make(this.#length * 2);
      larger.set(this.#values);
      this.#values = larger;
    }
    this.#values[this.#length] = value;
    this.#length += 1;
  }

  get length(): number {
    return this.#length;
  }

  finish(): T {
    return this.#values.slice(0, this.#length) as T;
  }
}

/** Packs areas one after another, so that they do not all have to be in memory. */
export class PolygonPacker {
  readonly #names: string[] = [];
  readonly #fills: Record<number, string> = {};
  readonly #strokes: Record<number, string> = {};
  readonly #areas = new Growing((length) => new Uint32Array(length));
  readonly #polygonEnds = new Growing((length) => new Uint32Array(length));
  readonly #ringEnds = new Growing((length) => new Uint32Array(length));
  readonly #positions = new Growing((length) => new Int32Array(length));

  add({ name, fill, stroke, polygons }: Area): void {
    const area = this.#names.push(name) - 1;
    if (fill !== undefined) this.#fills[area] = fill;
    if (stroke !== undefined) this.#strokes[area] = stroke;
    for (const rings of polygons) {
      for (const ring of rings) {
        for (const [lng, lat] of ring) {
          this.#positions.push(Math.round(lng * PER_DEGREE));
          this.#positions.push(Math.round(lat * PER_DEGREE));
        }
        this.#ringEnds.push(this.#positions.length / 2);
      }
      this.#polygonEnds.push(this.#ringEnds.length);
      this.#areas.push(area);
    }
  }

  finish(): PolygonSet {
    return {
      names: this.#names,
      fills: this.#fills,
      strokes: this.#strokes,
      areas: this.#areas.finish(),
      polygonEnds: this.#polygonEnds.finish(),
      ringEnds: this.#ringEnds.finish(),
      positions: this.#positions.finish(),
    };
  }
}

/** The file of a set: the length of the header, the header as JSON, and the arrays. */
export function encode(set: PolygonSet): readonly Uint8Array[] {
  const { names, fills, strokes, areas, polygonEnds, ringEnds, positions } = set;
  const header: Header = {
    names,
    fills,
    strokes,
    polygons: areas.length,
    rings: ringEnds.length,
    positions: positions.length,
  };
  const text = new TextEncoder().encode(JSON.stringify(header));
  // Spaces after the JSON, since the arrays have to start at a multiple of 4.
  const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(32);
  padded.set(text);
  return [new Uint32Array([padded.length]), padded, areas, polygonEnds, ringEnds, positions].map(
    ({ buffer, byteOffset, byteLength }) => new Uint8Array(buffer, byteOffset, byteLength),
  );
}

export function decode(file: ArrayBuffer): PolygonSet {
  const [headerLength = 0] = new Uint32Array(file, 0, 1);
  const text = new TextDecoder().decode(new Uint8Array(file, 4, headerLength));
  const { polygons, rings, positions, ...rest } = JSON.parse(text) as Header;
  let at = 4 + headerLength;
  const next = (length: number): number => {
    const start = at;
    at += 4 * length;
    return start;
  };
  return {
    ...rest,
    areas: new Uint32Array(file, next(polygons), polygons),
    polygonEnds: new Uint32Array(file, next(polygons), polygons),
    ringEnds: new Uint32Array(file, next(rings), rings),
    positions: new Int32Array(file, next(positions), positions),
  };
}

/** Writes the positions from `start` to `end` to `out`, in degrees. */
export function readDegrees(
  { positions }: PolygonSet,
  start: number,
  end: number,
  out: Float64Array,
): void {
  for (let i = 2 * start; i < 2 * end; i += 1) {
    out[i - 2 * start] = (positions[i] ?? 0) / PER_DEGREE;
  }
}
