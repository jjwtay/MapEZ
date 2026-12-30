/** Cuts lines and rings at a circle on the earth. Between two positions, they are straight in degrees. */
import type { CircleEdge } from "../types.js";
import { type Boundary, type Chain, type CutRing, isAlongPole } from "./chains.js";
import type { OpenRing, Position } from "./open-ring.js";
import { type ClosedRing, RingWriter } from "./ring-writer.js";
import { nearestTurn, TURN } from "./turns.js";

const RADIANS = Math.PI / 180;

/** How far from the circle a position can be to be on it: a tenth of a meter, in radians. */
const TOLERANCE = 1e-6 * RADIANS;

/**
 * The degrees of a line in which its distance from the middle of the circle
 * turns once at most. It is looked at in steps of that.
 */
const STEP = 1;

/** The degrees along the circle between two positions of the way along it. */
const ARC = 1;

/** Close to a pole, the way along the circle has more positions, until longitudes differ less than this. */
const FAR = 10;
/** But no more when they are as close as this, in degrees along the circle. */
const CLOSE = 1e-5;

/** How often an interval is halved to find where a line crosses the circle. */
const HALVINGS = 50;

/** Finds where a condition ends that is met at `from`, and not at `to`. */
function endOf(from: number, to: number, isMet: (at: number) => boolean): number {
  let [low, high] = [from, to];
  for (let i = 0; i < HALVINGS; i += 1) {
    const middle = (low + high) / 2;
    [low, high] = isMet(middle) ? [middle, high] : [low, middle];
  }
  return low;
}

/** The parts of a line or ring that are in a circle. */
interface Parts {
  readonly chains: readonly Chain[];
  /** Whether all of it is in the circle, so that it is not cut. */
  readonly isWhole: boolean;
}

/** By how much to move longitudes, and where their middle is then. */
interface Shift {
  readonly by: number;
  readonly middle: number;
}

/** Whether a place this far inside of a circle is in it, or on it. */
const isIn = (depth: number): boolean => depth > -TOLERANCE;

/** A circle on the earth, with what is needed to cut at it. */
export class Circle implements Boundary {
  readonly goesOn = true;
  readonly #lng0: number;
  readonly #sin0: number;
  readonly #cos0: number;
  readonly #sinRadius: number;
  readonly #cosRadius: number;

  constructor({ center: { lng, lat }, radius }: CircleEdge) {
    if (!Number.isFinite(lng) || !(Math.abs(lat) <= 90)) {
      throw new RangeError(`edge.center must be a place on the earth, got ${lng}, ${lat}`);
    }
    if (!(radius > 0 && radius < 180)) {
      throw new RangeError(`edge.radius must be more than 0 and less than 180, got ${radius}`);
    }
    this.#lng0 = lng;
    [this.#sin0, this.#cos0] = [Math.sin(lat * RADIANS), Math.cos(lat * RADIANS)];
    [this.#sinRadius, this.#cosRadius] = [Math.sin(radius * RADIANS), Math.cos(radius * RADIANS)];
  }

  /** To the east, to the north and up from the middle of the circle, in parts of the radius of the earth. */
  #vectorTo(lng: number, lat: number): readonly [number, number, number] {
    const [sin, cos] = [Math.sin(lat * RADIANS), Math.cos(lat * RADIANS)];
    const beside = (lng - this.#lng0) * RADIANS;
    const along = cos * Math.cos(beside);
    return [
      cos * Math.sin(beside),
      this.#cos0 * sin - this.#sin0 * along,
      this.#sin0 * sin + this.#cos0 * along,
    ];
  }

  /** How far inside of the circle a place is. Close to it, this is in radians. */
  #depthOf(lng: number, lat: number): number {
    return (this.#vectorTo(lng, lat)[2] - this.#cosRadius) / this.#sinRadius;
  }

  /** Where a place is on a flat map with the middle of the circle in its middle. */
  onMap([lng, lat]: Position): Position {
    const [x, y, z] = this.#vectorTo(lng, lat);
    const beside = Math.hypot(x, y);
    const part = beside === 0 ? 0 : Math.atan2(beside, z) / beside;
    return [x * part, y * part];
  }

  /** The degrees along the circle from its east, counterclockwise. Rounding must not part the same places. */
  placeOf([lng, lat]: Position): number {
    const [x, y] = this.#vectorTo(lng, lat);
    const angle = Math.atan2(y, x) / RADIANS;
    return (Math.round((angle < 0 ? angle + TURN : angle) * 1e9) / 1e9) % TURN;
  }

  /** A position on the circle, with a longitude that goes on from another one. */
  at(angle: number, near: number): Position {
    const [x, y, z] = [
      this.#sinRadius * Math.cos(angle * RADIANS),
      this.#sinRadius * Math.sin(angle * RADIANS),
      this.#cosRadius,
    ];
    const along = this.#cos0 * z - this.#sin0 * y;
    const up = this.#sin0 * z + this.#cos0 * y;
    const lng = this.#lng0 + Math.atan2(x, along) / RADIANS;
    return [nearestTurn(lng, near), Math.atan2(up, Math.hypot(x, along)) / RADIANS];
  }

  walk(writer: RingWriter, from: Position, to: Position): void {
    const start = this.placeOf(from);
    const place = this.placeOf(to);
    writer.add(...from, true);
    this.#walkArc(writer, from, start, place < start ? place + TURN : place);
  }

  /** Adds what is between two places on the circle. */
  #walkArc(writer: RingWriter, from: Position, start: number, end: number): void {
    const steps = Math.ceil((end - start) / ARC);
    let [last, lastAngle] = [from, start];
    const addBetween = (a: Position, angleA: number, b: Position, angleB: number): void => {
      if (Math.abs(b[0] - a[0]) <= FAR || angleB - angleA < CLOSE) {
        return;
      }
      const angle = (angleA + angleB) / 2;
      const middle = this.at(angle, a[0]);
      addBetween(a, angleA, middle, angle);
      writer.add(...middle, true);
      addBetween(middle, angle, this.at(angleB, middle[0]), angleB);
    };
    for (let i = 1; i <= steps; i += 1) {
      const angle = i === steps ? end : start + i * ARC;
      const next = this.at(angle, last[0]);
      addBetween(last, lastAngle, next, angle);
      const position = this.at(angle, writer.last ?? next[0]);
      if (i < steps) {
        writer.add(...position, true);
      }
      [last, lastAngle] = [position, angle];
    }
  }

  /** All of the circle as a ring that is no border. */
  ring(): ClosedRing | undefined {
    const writer = new RingWriter();
    const start = this.at(0, this.#lng0);
    writer.add(...start, true);
    this.#walkArc(writer, start, 0, TURN);
    return writer.close(true);
  }

  /** Where an edge goes over the circle, as parts of its length. */
  #crossingsOf([lng, lat]: Position, [toLng, toLat]: Position): readonly number[] {
    const [byLng, byLat] = [toLng - lng, toLat - lat];
    const depthAt = (part: number): number => this.#depthOf(lng + byLng * part, lat + byLat * part);
    const [first, last] = [depthAt(0), depthAt(1)];
    const longest = ((Math.abs(byLng) + Math.abs(byLat)) * RADIANS) / this.#sinRadius;
    if (isIn(first) === isIn(last) && Math.abs(first) + Math.abs(last) > longest) {
      // It is too short to get to the circle.
      return [];
    }
    /** Whether the edge goes deeper into the circle. */
    const isSinking = (part: number): boolean => {
      const [sin, cos] = [
        Math.sin((lat + byLat * part) * RADIANS),
        Math.cos((lat + byLat * part) * RADIANS),
      ];
      const beside = (lng + byLng * part - this.#lng0) * RADIANS;
      return (
        byLat * (this.#sin0 * cos - this.#cos0 * sin * Math.cos(beside)) -
          byLng * this.#cos0 * cos * Math.sin(beside) >
        0
      );
    };
    /** Where the edge goes over the circle on the way from inside to outside, in any direction. */
    const crossingFrom = (inside: number, outside: number): number =>
      Math.abs(depthAt(inside)) < TOLERANCE
        ? inside
        : endOf(inside, outside, (part) => depthAt(part) > 0);

    const crossings: number[] = [];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(byLng), Math.abs(byLat)) / STEP));
    for (let i = 0; i < steps; i += 1) {
      const [from, to] = [i / steps, (i + 1) / steps];
      const [isFromIn, isToIn] = [isIn(depthAt(from)), isIn(depthAt(to))];
      const [sinks, stillSinks] = [isSinking(from), isSinking(to)];
      /** Where it is the deepest or the highest, if that is on the way. */
      const turn =
        sinks === stillSinks ? undefined : endOf(from, to, (part) => isSinking(part) === sinks);
      const isTurnIn = turn !== undefined && isIn(depthAt(turn));
      if (isFromIn && isToIn) {
        if (turn !== undefined && !isTurnIn) {
          crossings.push(crossingFrom(from, turn), crossingFrom(to, turn));
        }
      } else if (isFromIn) {
        crossings.push(crossingFrom(turn !== undefined && isTurnIn && sinks ? turn : from, to));
      } else if (isToIn) {
        crossings.push(crossingFrom(turn !== undefined && isTurnIn && sinks ? turn : to, from));
      } else if (turn !== undefined && isTurnIn && depthAt(turn) > TOLERANCE) {
        crossings.push(crossingFrom(turn, from), crossingFrom(turn, to));
      }
    }
    return crossings;
  }

  /** Whether a chain only touches the circle, or goes along it. */
  #isBeside(chain: Chain): boolean {
    const isOn = (lng: number, lat: number): boolean =>
      Math.abs(this.#depthOf(lng, lat)) < 2 * TOLERANCE;
    return chain.every(([lng, lat], i) => {
      const [toLng, toLat] = chain[i + 1] ?? [lng, lat];
      return isOn(lng, lat) && isOn((lng + toLng) / 2, (lat + toLat) / 2);
    });
  }

  /**
   * Cuts a line.
   *
   * @param again - The end of the line that leads back to the start of a ring.
   */
  partsOf(positions: readonly Position[], again?: Position): Parts {
    const [first] = positions;
    if (first === undefined) {
      return { chains: [], isWhole: false };
    }
    const startsInside = isIn(this.#depthOf(...first));
    const chains: Position[][] = startsInside ? [[first]] : [];
    let isInside = startsInside;
    let isCut = false;
    const all = again === undefined ? positions : [...positions, again];
    for (let i = 1; i < all.length; i += 1) {
      const [from, to] = [all[i - 1] ?? first, all[i] ?? first];
      for (const part of this.#crossingsOf(from, to)) {
        const crossing: Position = [
          from[0] + (to[0] - from[0]) * part,
          from[1] + (to[1] - from[1]) * part,
        ];
        if (isInside) {
          chains.at(-1)?.push(crossing);
        } else {
          chains.push([crossing]);
        }
        isInside = !isInside;
        isCut = true;
      }
      if (isInside) {
        chains.at(-1)?.push(to);
      }
    }
    if (isCut && again !== undefined && startsInside && isInside) {
      // The last part leads to the first one.
      const [start = [], ...others] = chains;
      const by = again[0] - first[0];
      const end = others.at(-1);
      end?.push(...start.slice(1).map(([lng, lat]): Position => [lng + by, lat]));
      chains.shift();
    }
    return {
      chains: isCut ? chains.filter((chain) => !this.#isBeside(chain)) : [],
      isWhole: !isCut && startsInside,
    };
  }

  /** Cuts a ring. */
  cutRing({ positions, turns }: OpenRing): CutRing {
    const [first] = positions;
    if (first === undefined) {
      return { chains: [], whole: undefined };
    }
    const again: Position = [first[0] + turns * TURN, first[1]];
    const { chains, isWhole } = this.partsOf(positions, again);
    if (!isWhole) {
      return { chains, whole: undefined };
    }
    const all = [...positions, again];
    const cuts = all.map((position, i) => isAlongPole(position, all[i + 1]));
    return { chains, whole: { positions: all, cuts } };
  }

  /** By how much to move longitudes, so that their middle is the nearest to another, or to that of the circle. */
  shiftOf(positions: readonly Position[], near = this.#lng0): Shift {
    let [min, max] = [Infinity, -Infinity];
    for (const [lng] of positions) {
      min = Math.min(min, lng);
      max = Math.max(max, lng);
    }
    const middle = nearestTurn((min + max) / 2, near);
    return { by: middle - (min + max) / 2, middle };
  }
}
