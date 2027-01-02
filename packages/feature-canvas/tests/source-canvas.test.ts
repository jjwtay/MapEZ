import type { FeatureSource, FeatureView, ShapeFeature } from "@mapez/client-core";
import type { Mapi } from "@mapez/mapi";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { type DrawOptions, type ShownFeatures, SourceCanvas } from "../src/index.js";
import { FakeContext } from "./fake-context.js";

const mapi: Mapi = { latLngAltToContainerPoint: ({ lat, lng }) => ({ x: lng * 10, y: lat * 10 }) };
const options: DrawOptions = { mapi, area: [0, 0, 100, 100] };
/** One part of the world. */
const VIEW: FeatureView = { box: [1, 1, 9, 9], resolution: 0.1 };
const OTHER: FeatureView = { box: [101, 1, 109, 9], resolution: 0.1 };

const point = (id: number): ShapeFeature => ({
  id,
  properties: {},
  source: undefined,
  geometry: { type: "Point", coordinates: [id, 5] },
});

interface Asked {
  readonly signal: AbortSignal;
  readonly answer: (features: readonly ShapeFeature[]) => Promise<void>;
  readonly fail: (error: Error) => Promise<void>;
}

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** Features that a test answers for. */
function featuresOf(
  more: Partial<ShownFeatures> = {},
): ShownFeatures & { readonly asked: Asked[] } {
  const asked: Asked[] = [];
  const source: FeatureSource = {
    isSimplified: true,
    async *load({ signal }) {
      yield await new Promise<readonly ShapeFeature[]>((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new DOMException("No", "AbortError")));
        asked.push({
          signal,
          answer: (features) => {
            resolve(features);
            return settled();
          },
          fail: (error) => {
            reject(error);
            return settled();
          },
        });
      });
    },
  };
  return { source, asked, styleOf: () => ({ fill: "red" }), ...more };
}

const log: string[] = [];
const create = (): SourceCanvas =>
  new SourceCanvas({
    onChange: () => log.push("change"),
    onError: (error) => log.push(String(error)),
    onLoading: () => log.push("loading"),
    onLoad: () => log.push("load"),
  });

/** What is drawn, by its place. */
function drawn(canvas: SourceCanvas, view: FeatureView | undefined = VIEW): readonly number[] {
  const context = new FakeContext();
  canvas.draw(context, view, options);
  return context.painted.map(({ parts }) => ((parts[0]?.[0]?.[0] ?? 0) + 5) / 10);
}

beforeEach(() => {
  log.length = 0;
});

describe("SourceCanvas", () => {
  it("draws what it has loaded, and knows what is where", async () => {
    const canvas = create();
    const features = featuresOf();
    canvas.show(features);
    expect(log).toEqual(["change"]);
    void canvas.load(VIEW);
    expect(log).toEqual(["change", "loading"]);
    expect(drawn(canvas)).toEqual([]);
    await features.asked[0]?.answer([point(3), point(5)]);
    expect(log).toEqual(["change", "loading", "change", "load"]);
    expect(drawn(canvas)).toEqual([3, 5]);
    expect(canvas.featuresAt({ x: 30, y: 50 }).map(({ id }) => id)).toEqual([3]);
    expect(canvas.featuresAt({ x: 40, y: 50 }, 20).map(({ id }) => id)).toEqual([5, 3]);
    // Without a view, nothing is shown.
    canvas.draw(new FakeContext(), undefined, options);
    expect(canvas.featuresAt({ x: 30, y: 50 })).toEqual([]);
  });

  it("asks once for a view", async () => {
    const canvas = create();
    const features = featuresOf();
    void canvas.load(VIEW);
    canvas.show(features);
    void canvas.load(VIEW);
    void canvas.load({ ...VIEW });
    expect(features.asked).toHaveLength(1);
    expect(log.filter((one) => one === "loading")).toHaveLength(1);
    const view = { resolutionIn: () => 1 };
    void canvas.load(view);
    void canvas.load(view);
    expect(log.filter((one) => one === "loading")).toHaveLength(2);
    void canvas.load({ ...view });
    expect(log.filter((one) => one === "loading")).toHaveLength(3);
  });

  it("shows the old features until there are new ones", async () => {
    const canvas = create();
    const [old, next] = [featuresOf(), featuresOf({ styleOf: () => ({ stroke: "blue" }) })];
    canvas.show(old);
    void canvas.load(VIEW);
    await old.asked[0]?.answer([point(3)]);
    canvas.show(next);
    void canvas.load(VIEW);
    expect(drawn(canvas)).toEqual([3]);
    await next.asked[0]?.answer([point(4)]);
    expect(drawn(canvas)).toEqual([4]);
    canvas.show(undefined);
    expect(drawn(canvas)).toEqual([]);
  });

  it("tells only of the last view", async () => {
    const canvas = create();
    const features = featuresOf();
    canvas.show(features);
    void canvas.load(VIEW);
    void canvas.load(OTHER);
    expect(features.asked[0]?.signal.aborted).toBe(true);
    await settled();
    expect(log).toEqual(["change", "loading", "loading"]);
    await features.asked[1]?.answer([]);
    expect(log.at(-1)).toBe("load");
  });

  it("tells an error once, and tries again with the next view", async () => {
    const canvas = create();
    const features = featuresOf();
    canvas.show(features);
    void canvas.load(VIEW);
    await features.asked[0]?.fail(new Error("Too busy"));
    void canvas.load(VIEW);
    expect(log.filter((one) => one.includes("Too busy"))).toHaveLength(1);
    expect(features.asked).toHaveLength(1);
    void canvas.load({ ...VIEW, box: [1, 1, 8, 8] });
    expect(features.asked).toHaveLength(2);
  });

  it("tells once when it does not show all", async () => {
    const canvas = create();
    const source: FeatureSource = {
      isSimplified: true,
      async *load() {
        yield [point(3)];
        yield [point(4)];
      },
    };
    canvas.show({ source, maxFeatures: 1 });
    await canvas.load(VIEW);
    await canvas.load(OTHER);
    const errors = log.filter((one) => one.startsWith("Error"));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("more than 1 features");
  });

  it("stops what is on its way, and can go on", async () => {
    const canvas = create();
    const features = featuresOf();
    canvas.show(features);
    void canvas.load(VIEW);
    canvas.stop();
    await settled();
    expect(features.asked[0]?.signal.aborted).toBe(true);
    expect(log.some((one) => one.includes("Error"))).toBe(false);
    void canvas.load(VIEW);
    await features.asked[1]?.answer([point(3)]);
    expect(drawn(canvas)).toEqual([3]);
  });

  it("has errors in the console if nobody takes them", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const canvas = new SourceCanvas();
    const features = featuresOf();
    canvas.show(features);
    void canvas.load(VIEW);
    await features.asked[0]?.fail(new Error("Too busy"));
    expect(error).toHaveBeenCalledWith(new Error("Too busy"));
    error.mockRestore();
  });

  it("keeps the kind of its features", () => {
    interface Road extends ShapeFeature {
      readonly lanes: number;
    }
    expectTypeOf(new SourceCanvas<Road>().featuresAt).returns.toEqualTypeOf<readonly Road[]>();
  });
});
