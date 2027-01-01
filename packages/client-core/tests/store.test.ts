import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type Box,
  type FeatureRequest,
  type FeatureSource,
  FeatureStore,
  type FeatureStoreOptions,
  type FeatureView,
  type ShapeFeature,
} from "../src/index.js";

const point = (id: number, lng = 0, lat = 0): ShapeFeature => ({
  id,
  properties: {},
  source: undefined,
  geometry: { type: "Point", coordinates: [lng, lat] },
});

const named = (id: number, zoom: string): ShapeFeature => ({ ...point(id), properties: { zoom } });

/** How large a pixel is at a zoom of web mercator. */
const resolutionAt = (zoom: number): number => 360 / 256 / 2 ** zoom;

const viewOf = (box: Box, zoom: number): FeatureView => ({ box, resolution: resolutionAt(zoom) });
/** One cell in the north east of 0, 0. */
const SMALL = viewOf([1, 1, 2, 2], 7);

interface Waiting {
  readonly resolve: (page: Page) => void;
  readonly reject: (error: Error) => void;
}

interface Page {
  readonly features: readonly ShapeFeature[];
  readonly isLast: boolean;
}

interface Asked extends FeatureRequest {
  /** Gives a page, and says whether it is the last one. */
  readonly page: (features: readonly ShapeFeature[], isLast?: boolean) => Promise<void>;
  readonly fail: (error: Error) => void;
}

/** Waits until all that can go on has done so. */
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

async function* pagesOf(next: () => Promise<Page>): AsyncGenerator<readonly ShapeFeature[]> {
  const { features, isLast } = await next();
  yield features;
  if (!isLast) {
    yield* pagesOf(next);
  }
}

/** A source that a test answers for. */
function sourceOf(isSimplified: boolean): { asked: Asked[]; source: FeatureSource } {
  const asked: Asked[] = [];
  const load = (request: FeatureRequest): AsyncIterable<readonly ShapeFeature[]> => {
    let waiting: Waiting | undefined;
    const fail = (error: Error): void => waiting?.reject(error);
    request.signal.addEventListener("abort", () => fail(new DOMException("No", "AbortError")));
    asked.push({
      ...request,
      page(features, isLast = true) {
        waiting?.resolve({ features, isLast });
        return settled();
      },
      fail,
    });
    return pagesOf(() => {
      return new Promise((resolve, reject) => {
        waiting = { resolve, reject };
      });
    });
  };
  return { asked, source: { isSimplified, load } };
}

function setUp(isSimplified = true, options: FeatureStoreOptions = {}) {
  const { asked, source } = sourceOf(isSimplified);
  return { asked, store: new FeatureStore(source, options) };
}

/** The parts that a view needs. */
function boxesFor(view: FeatureView): readonly Box[] {
  const { asked, store } = setUp();
  void store.load(view);
  return asked.map(({ box }) => box);
}

const idsIn = (store: FeatureStore, view: FeatureView): readonly unknown[] =>
  store.within(view).map(({ id }) => id);

describe("FeatureStore", () => {
  it("loads the parts of the world that a view shows", async () => {
    const { asked, store } = setUp();
    const loading = store.load(viewOf([-10, -10, 10, 10], 5));
    expect(asked.map(({ box }) => box)).toEqual([
      [-22.5, -22.5, 0, 0],
      [0, -22.5, 22.5, 0],
      [-22.5, 0, 0, 22.5],
      [0, 0, 22.5, 22.5],
    ]);
    await Promise.all(asked.map(({ page }, index) => page([point(index)])));
    await loading;
    expect(idsIn(store, viewOf([-10, -10, 10, 10], 5))).toEqual([0, 1, 2, 3]);
    expect(idsIn(store, viewOf([1, 1, 10, 10], 5))).toEqual([3]);
  });

  it("has larger parts when it is further away", () => {
    expect(boxesFor(viewOf([1, 1, 2, 2], 9))).toEqual(
      [[0, 0, 1.40625, 1.40625]].concat([
        [1.40625, 0, 2.8125, 1.40625],
        [0, 1.40625, 1.40625, 2.8125],
        [1.40625, 1.40625, 2.8125, 2.8125],
      ]),
    );
    expect(boxesFor(viewOf([1, 1, 2, 2], 6.5))).toEqual([[0, 0, 5.625, 5.625]]);
    expect(boxesFor(viewOf([-180, -85, 180, 85], 2))).toEqual([
      [-180, -90, 0, 90],
      [0, -90, 180, 90],
    ]);
    expect(boxesFor(viewOf([-500, -120, 500, 120], 0))).toEqual([[-180, -90, 180, 90]]);
  });

  it("knows that the world goes on beyond 180 degrees", () => {
    expect(boxesFor(viewOf([170, 1, 190, 2], 5))).toEqual([
      [157.5, 0, 180, 22.5],
      [-180, 0, -157.5, 22.5],
    ]);
    expect(boxesFor(viewOf([-550, 1, -541, 2], 5))).toEqual([[157.5, 0, 180, 22.5]]);
    // All around the world, and some of it twice.
    expect(boxesFor(viewOf([-200, 1, 200, 2], 3))).toHaveLength(4);
  });

  it("does not ask for a thousand parts of a strange view", () => {
    const boxes = boxesFor(viewOf([-180, 60, 180, 90], 9));
    expect(boxes.length).toBeLessThanOrEqual(64);
    expect(boxes.length).toBeGreaterThan(16);
  });

  it("has the same parts when a pixel is almost as large as at a zoom", () => {
    // Maps do not agree on how large the earth is.
    const box = [1, 1, 2, 2] as const;
    expect(boxesFor({ box, resolution: resolutionAt(7) * 0.9989 })).toEqual(boxesFor(SMALL));
    expect(boxesFor({ box, resolution: resolutionAt(7) * 0.9 })).not.toEqual(boxesFor(SMALL));
  });

  it("has nothing beyond the poles, and no end of smaller parts", () => {
    expect(boxesFor(viewOf([0, 91, 1, 95], 5))).toEqual([]);
    expect(boxesFor(viewOf([0, -95, 1, -91], 5))).toEqual([[0, -90, 22.5, -67.5]]);
    const [[west, , east] = [0, 0, 0, 0]] = boxesFor(viewOf([1, 1, 1, 1], 30));
    expect(east - west).toBeCloseTo(360 / 2 ** 20, 9);
  });

  it("says which details are too small to see", () => {
    const { asked, store } = setUp();
    void store.load(SMALL);
    expect(asked[0]?.detail).toBeCloseTo(resolutionAt(7) / 2, 3);
    void store.load(viewOf([1, 62, 2, 63], 7));
    // A degree to the north is twice as long there, as on most maps.
    expect((asked[1]?.detail ?? 0) / (asked[0]?.detail ?? 1)).toBeCloseTo(0.43, 2);
    void store.load(viewOf([-180, -90, 180, 90], 0));
    expect(asked[2]?.detail).toBeGreaterThan(0.1);
  });

  it("keeps what it has", async () => {
    const { asked, store } = setUp();
    const first = store.load(SMALL);
    const second = store.load(SMALL);
    expect(asked).toHaveLength(1);
    await asked[0]?.page([point(1)]);
    await Promise.all([first, second]);
    await store.load(SMALL);
    await store.load(viewOf([2, 2, 3, 3], 7));
    expect(asked).toHaveLength(1);
    void store.load(viewOf([2, 2, 7, 3], 7));
    expect(asked).toHaveLength(2);
  });

  it("stops what is not needed any more, and only that", async () => {
    const { asked, store } = setUp();
    const first = store.load(viewOf([1, 1, 7, 2], 7));
    void store.load(viewOf([6, 1, 7, 2], 7));
    expect(asked.map(({ signal }) => signal.aborted)).toEqual([true, false]);
    await asked[1]?.page([point(1)]);
    await first;
    void store.load(SMALL);
    expect(asked).toHaveLength(3);
    store.stop();
    expect(asked[2]?.signal.aborted).toBe(true);
    expect(idsIn(store, viewOf([6, 1, 7, 2], 7))).toEqual([1]);
  });

  it("shows each page when it comes, and keeps it when the rest is stopped", async () => {
    const onChange = vi.fn<() => void>();
    const { asked, store } = setUp(true, { onChange });
    void store.load(SMALL);
    await asked[0]?.page([point(1), point(2)], false);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(idsIn(store, SMALL)).toEqual([1, 2]);
    store.stop();
    await settled();
    expect(idsIn(store, SMALL)).toEqual([1, 2]);
    void store.load(SMALL);
    expect(asked).toHaveLength(2);
    await asked[1]?.page([point(2)], false);
    expect(idsIn(store, SMALL)).toEqual([1, 2]);
    await asked[1]?.page([point(3)]);
    expect(idsIn(store, SMALL)).toEqual([1, 2, 3]);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("shows what it has of other zooms until all is there", async () => {
    const { asked, store } = setUp();
    const zoomsIn = (view: FeatureView): readonly unknown[] =>
      store.within(view).map(({ id, properties }) => `${id} ${String(properties["zoom"])}`);
    void store.load(viewOf([1, 1, 2, 2], 3));
    await asked[0]?.page([named(1, "far"), named(2, "far")]);
    void store.load(viewOf([1, 1, 7, 2], 7));
    await asked[1]?.page([named(1, "near")]);
    expect(zoomsIn(viewOf([1, 1, 7, 2], 7))).toEqual(["1 near", "2 far"]);
    await asked[2]?.page([]);
    expect(zoomsIn(viewOf([1, 1, 7, 2], 7))).toEqual(["1 near"]);
    // The closest zoom is the best one.
    expect(zoomsIn(viewOf([1, 1, 2, 2], 6))).toEqual(["1 near", "2 far"]);
    expect(zoomsIn(viewOf([1, 1, 2, 2], 2))).toEqual(["1 far", "2 far"]);
    expect(zoomsIn(viewOf([-9, 1, -8, 2], 7))).toEqual([]);
  });

  it("does not ask again for points when the map zooms in", async () => {
    const { asked, store } = setUp(false);
    void store.load(viewOf([1, 1, 2, 2], 3));
    await asked[0]?.page([point(1, 1.5, 1.5)]);
    await store.load(SMALL);
    expect(asked).toHaveLength(1);
    expect(idsIn(store, SMALL)).toEqual([1]);
    void store.load(viewOf([-2, 1, -1, 2], 7));
    expect(asked).toHaveLength(2);
    void store.load(viewOf([1, 1, 2, 2], 1));
    expect(asked).toHaveLength(3);
  });

  it("has a limit for each part, and says so", async () => {
    const { asked, store } = setUp(false, { maxFeatures: 3 });
    const far = viewOf([1, 1, 2, 2], 3);
    const loading = store.load(far);
    await asked[0]?.page([point(1), point(2)], false);
    expect(store.hasMore(far)).toBe(false);
    await asked[0]?.page([point(3), point(4)], false);
    expect(store.hasMore(far)).toBe(false);
    await asked[0]?.page([point(5)], false);
    await loading;
    expect(asked[0]?.signal.aborted).toBe(true);
    expect(store.hasMore(far)).toBe(true);
    expect(idsIn(store, far)).toEqual([1, 2, 3, 4]);
    await store.load(far);
    expect(asked).toHaveLength(1);
    // Closer by, there can be more of them.
    void store.load(SMALL);
    expect(asked).toHaveLength(2);
    await asked[1]?.page([point(5), point(6), point(7)]);
    expect(store.hasMore(SMALL)).toBe(false);
  });

  it("has an error of the server, and tries again", async () => {
    const { asked, store } = setUp();
    const loading = store.load(viewOf([1, 1, 7, 2], 7));
    asked[0]?.fail(new Error("Too busy"));
    await expect(loading).rejects.toThrow("Too busy");
    expect(asked[1]?.signal.aborted).toBe(false);
    void store.load(viewOf([1, 1, 7, 2], 7));
    expect(asked).toHaveLength(3);
  });

  it("has an order that stays, and features without an id", async () => {
    const { asked, store } = setUp();
    void store.load(viewOf([1, 1, 7, 2], 7));
    const { id: _, ...unnamed } = point(0);
    await asked[1]?.page([point(10), point(9), { ...point(0), id: "b" }]);
    await asked[0]?.page([point(9), point(2), unnamed, { ...unnamed }, { ...point(0), id: "a" }]);
    const ids = idsIn(store, viewOf([1, 1, 7, 2], 7));
    expect(ids.filter((id) => typeof id === "number")).toEqual([2, 9, 10]);
    expect(ids).toHaveLength(7);
  });

  it("has all when there are just as many as there may be", async () => {
    const { asked, store } = setUp(true, { maxFeatures: 2 });
    void store.load(SMALL);
    await asked[0]?.page([point(1), point(2)]);
    expect(store.hasMore(SMALL)).toBe(false);
    void store.load(viewOf([-2, 1, -1, 2], 7));
    await asked[1]?.page([point(1), point(2)], false);
    await asked[1]?.page([point(3)], false);
    expect(store.hasMore(viewOf([-2, 1, -1, 2], 7))).toBe(true);
    expect(idsIn(store, viewOf([-2, 1, -1, 2], 7))).toEqual([1, 2]);
  });

  it("has up to 5000 features in a part", async () => {
    const { asked, store } = setUp();
    void store.load(SMALL);
    const many = Array.from({ length: 4999 }, (_, id) => point(id));
    await asked[0]?.page(many, false);
    await asked[0]?.page([point(4999)], false);
    expect(store.hasMore(SMALL)).toBe(false);
    await asked[0]?.page([point(5000)], false);
    expect(store.hasMore(SMALL)).toBe(true);
    expect(store.within(SMALL)).toHaveLength(5000);
  });

  it("does not need a source that knows how to stop", async () => {
    const onChange = vi.fn<() => void>();
    let goOn: (() => void) | undefined;
    let count = 0;
    const source: FeatureSource = {
      isSimplified: true,
      async *load({ signal }) {
        count += 1;
        yield [point(1)];
        await new Promise<void>((resolve) => {
          goOn = resolve;
        });
        // The first time, it gives what it has. The second time, it ends without a word.
        if (count === 1 || !signal.aborted) {
          yield [point(2)];
        }
      },
    };
    const store = new FeatureStore(source, { onChange });
    const loadAndStop = async (calls: number): Promise<void> => {
      void store.load(SMALL);
      await settled();
      store.stop();
      goOn?.();
      await settled();
      expect(onChange).toHaveBeenCalledTimes(calls);
      expect(idsIn(store, SMALL)).toEqual([1]);
    };
    await loadAndStop(1);
    await loadAndStop(2);
    void store.load(SMALL);
    await settled();
    expect(count).toBe(3);
  });

  it("forgets what was not needed for long", async () => {
    const { asked, store } = setUp();
    // Each view needs one part.
    const views = Array.from({ length: 201 }, (_, x) => {
      const west = (x * 360) / 256 - 180;
      return viewOf([west + 0.1, 1, west + 0.2, 1.1], 9);
    });
    const load = async (index: number): Promise<void> => {
      void store.load(views[index] ?? SMALL);
      await asked.at(-1)?.page([point(index)]);
    };
    await views
      .slice(0, 200)
      .reduce((before, _, index) => before.then(() => load(index)), settled());
    await load(0);
    expect(asked).toHaveLength(200);
    // One more than it keeps. The second one was not needed for the longest time.
    await load(200);
    await load(0);
    await load(2);
    expect(asked).toHaveLength(201);
    await load(1);
    expect(asked).toHaveLength(202);
  });

  it("keeps the kind of its features", () => {
    interface Road extends ShapeFeature {
      readonly lanes: number;
    }
    const source: FeatureSource<Road> = { isSimplified: false, async *load() {} };
    expectTypeOf(new FeatureStore(source).within(SMALL)).toEqualTypeOf<readonly Road[]>();
  });
});
