/** Corners in the coordinates of a scene, one after the other: x, y, z, x, y, z. It is fast for many. */
export type Track = Readonly<ArrayLike<number>>;

/** A plane, by what {@link sideOf} needs of it. */
export type Plane = readonly [x: number, y: number, z: number, constant: number];

/** How far in front of a plane a place is. It is negative behind it. */
export const sideOf = ([a, b, c, constant]: Plane, x: number, y: number, z: number): number =>
  a * x + b * y + c * z + constant;

/** Calls a function for each corner, with the plane's side that it is on. */
export function walk(
  track: Track,
  plane: Plane,
  visit: (side: number, x: number, y: number, z: number) => void,
): void {
  for (let index = 0; index < track.length; index += 3) {
    const x = track[index] ?? 0;
    const y = track[index + 1] ?? 0;
    const z = track[index + 2] ?? 0;
    visit(sideOf(plane, x, y, z), x, y, z);
  }
}

/** How many corners are in front of a plane. */
export function countBefore(track: Track, plane: Plane): number {
  let count = 0;
  walk(track, plane, (side) => {
    count += side >= 0 ? 1 : 0;
  });
  return count;
}

/** What is called on the way along a track, for {@link follow}. */
interface Visitor {
  /** For a corner in front of the plane. */
  readonly before: (x: number, y: number, z: number) => void;
  /** For a corner behind it. */
  readonly behind: (x: number, y: number, z: number) => void;
  /** For a place in the plane, between two corners on different sides of it. */
  readonly through: (x: number, y: number, z: number, isComing: boolean) => void;
}

/** Follows a track, and tells where it goes through a plane. */
export function follow(track: Track, plane: Plane, { before, behind, through }: Visitor): void {
  let last: readonly [side: number, x: number, y: number, z: number] | undefined;
  walk(track, plane, (side, x, y, z) => {
    const isBefore = side >= 0;
    if (last && last[0] >= 0 !== isBefore) {
      const [lastSide, lastX, lastY, lastZ] = last;
      const part = lastSide / (lastSide - side);
      through(
        lastX + (x - lastX) * part,
        lastY + (y - lastY) * part,
        lastZ + (z - lastZ) * part,
        isBefore,
      );
    }
    (isBefore ? before : behind)(x, y, z);
    last = [side, x, y, z];
  });
}

/** The parts of a line that are in front of a plane. */
export function linesBefore(track: Track, plane: Plane): readonly Track[] {
  const parts: number[][] = [];
  let part: number[] | undefined;
  const add = (x: number, y: number, z: number): void => {
    if (!part) {
      part = [];
      parts.push(part);
    }
    part.push(x, y, z);
  };
  follow(track, plane, {
    before: add,
    behind: () => {
      part = undefined;
    },
    through: add,
  });
  return parts;
}

/** What of a ring is in front of a plane, as a ring that runs along it. */
export function ringBefore(track: Track, plane: Plane): Track {
  const ring: number[] = [];
  const add = (x: number, y: number, z: number): void => {
    ring.push(x, y, z);
  };
  follow(track, plane, { before: add, behind: () => {}, through: add });
  return ring;
}
