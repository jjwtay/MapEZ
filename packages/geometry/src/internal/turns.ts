/** The degrees around the earth. */
export const TURN = 360;

/** Closer to a pole than this, in degrees, is on it. */
const POLE = 90 - 1e-9;

export const isOnPole = (lat: number): boolean => Math.abs(lat) > POLE;

/** Shifts a longitude by whole turns to the one nearest `target`. */
export function nearestTurn(lng: number, target: number): number {
  return lng + TURN * Math.round((target - lng) / TURN);
}

/** The number of the first position of a ring. */
export const startOf = (ringEnds: ArrayLike<number>, ring: number): number =>
  ring === 0 ? 0 : (ringEnds[ring - 1] ?? 0);

/** The pole on whose side a ring around the earth is: `1` for the north, `-1` for the south. */
export const poleOf = (latitudes: readonly number[]): 1 | -1 =>
  latitudes.reduce((sum, lat) => sum + lat, 0) < 0 ? -1 : 1;
