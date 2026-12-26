/** Measures how long tiles take, from the request until the page has the image. */

/** Tiles that were asked for together: from the first request until none is pending. */
export interface Batch {
  readonly tiles: number;
  readonly totalMs: number;
  readonly medianMs: number;
  readonly slowestMs: number;
}

/**
 * Times tiles.
 *
 * @param onBatch - Is called when no tile is pending any more.
 * @param now - The clock, in milliseconds.
 * @returns A function that times a tile, and gives it back. One that fails is not counted.
 */
export function tileTimer(
  onBatch: (batch: Batch) => void,
  now: () => number = () => performance.now(),
): <T>(tile: Promise<T>) => Promise<T> {
  let pending = 0;
  let batchStart = 0;
  /** From the fastest to the slowest. */
  let times: number[] = [];

  function end(): void {
    pending -= 1;
    if (pending > 0 || times.length === 0) {
      return;
    }
    onBatch({
      tiles: times.length,
      totalMs: now() - batchStart,
      medianMs: times[Math.floor(times.length / 2)] ?? 0,
      slowestMs: times.at(-1) ?? 0,
    });
  }

  return async (tile) => {
    const start = now();
    if (pending === 0) {
      batchStart = start;
      times = [];
    }
    pending += 1;
    try {
      const result = await tile;
      const took = now() - start;
      const slower = times.findIndex((other) => other > took);
      times.splice(slower === -1 ? times.length : slower, 0, took);
      return result;
    } finally {
      end();
    }
  };
}
