import { describe, expect, it, vi } from "vitest";
import { type Batch, tileTimer } from "../../demo/polygons/timings.js";

/** A tile that the test ends. */
class PendingTile {
  readonly #settle: { resolve: (image: string) => void; reject: (error: Error) => void }[] = [];
  readonly image = new Promise<string>((resolve, reject) => {
    this.#settle.push({ resolve, reject });
  });
  done(): void {
    for (const { resolve } of this.#settle) resolve("image");
  }
  fail(error: Error): void {
    for (const { reject } of this.#settle) reject(error);
  }
}

/** A timer with a clock of the test. */
function setup() {
  let now = 0;
  const onBatch = vi.fn<(batch: Batch) => void>();
  const timed = tileTimer(onBatch, () => now);
  return {
    onBatch,
    tile() {
      const pending = new PendingTile();
      return {
        shown: timed(pending.image),
        done: () => pending.done(),
        fail: (error: Error) => pending.fail(error),
      };
    },
    at(time: number) {
      now = time;
    },
  };
}

describe("tileTimer", () => {
  it("tells how long the tiles took, once none is pending", async () => {
    const { onBatch, tile, at } = setup();
    const [a, b, c] = [tile(), tile(), tile()];
    at(10);
    a.done();
    expect(await a.shown).toBe("image");
    at(30);
    b.done();
    await b.shown;
    expect(onBatch).not.toHaveBeenCalled();
    at(100);
    c.done();
    await c.shown;
    expect(onBatch).toHaveBeenCalledExactlyOnceWith({
      tiles: 3,
      totalMs: 100,
      medianMs: 30,
      slowestMs: 100,
    });
  });

  it("starts anew for the next tiles", async () => {
    const { onBatch, tile, at } = setup();
    const first = tile();
    at(50);
    first.done();
    await first.shown;
    at(1000);
    const second = tile();
    at(1007);
    second.done();
    await second.shown;
    expect(onBatch).toHaveBeenLastCalledWith({
      tiles: 1,
      totalMs: 7,
      medianMs: 7,
      slowestMs: 7,
    });
  });

  it("leaves out tiles that fail, such as those that are not needed any more", async () => {
    const { onBatch, tile, at } = setup();
    const [a, b] = [tile(), tile()];
    at(5);
    a.done();
    await a.shown;
    at(9);
    b.fail(new Error("aborted"));
    await expect(b.shown).rejects.toThrow("aborted");
    expect(onBatch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ tiles: 1 }));
    const c = tile();
    c.fail(new Error("aborted"));
    await expect(c.shown).rejects.toThrow("aborted");
    expect(onBatch).toHaveBeenCalledOnce();
  });
});
