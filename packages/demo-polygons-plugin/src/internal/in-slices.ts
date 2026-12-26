import { yieldToMessages } from "@map-worker/core/plugin";

/** How long to work before messages get a turn, such as one that stops the work. */
const SLICE_MS = 8;
/** How many steps that did nothing are between two looks at the clock. */
const IDLE_STEPS = 1024;

/**
 * Calls `step` with the numbers from 0 to `count`, and lets messages through in between.
 *
 * @param step - Says whether it did something that can take time.
 * @param signal - Stops the work with its reason when it is aborted.
 */
export async function inSlices(
  count: number,
  step: (index: number) => boolean,
  signal?: AbortSignal,
  from = 0,
): Promise<void> {
  const end = performance.now() + SLICE_MS;
  for (let index = from; index < count; index += 1) {
    if ((step(index) || index % IDLE_STEPS === 0) && performance.now() >= end) {
      return yieldToMessages().then(() => {
        signal?.throwIfAborted();
        return inSlices(count, step, signal, index + 1);
      });
    }
  }
}
