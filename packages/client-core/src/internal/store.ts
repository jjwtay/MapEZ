import type {
  Box,
  FeatureRequest,
  FeatureSource,
  FeatureStoreOptions,
  FeatureView,
  PerspectiveView,
  ShapeFeature,
} from "../types.js";

/** How many pixels of the map a cell has at most. */
const CELL_SIZE = 512;
/** How far a zoom can be from that of a level, which is not seen. */
const ROUNDING = 0.01;
/** The smallest cells are some 40 meters wide. */
const MAX_LEVEL = 20;
/** A view has more cells only near a pole. They can be larger there. */
const MAX_CELLS = 64;
/** How many cells to keep. */
const KEPT_CELLS = 200;

/** A part of the world. Each level has cells of half the size of those before, from 360 degrees on. */
interface Place {
  readonly level: number;
  readonly x: number;
  readonly y: number;
}

/** What is known of a place. */
interface Cell<F> {
  readonly place: Place;
  /** By id. */
  readonly features: Map<unknown, F>;
  /** All features are there (`whole`), or as many as there may be (`full`), or only some of them. */
  state: "some" | "full" | "whole";
  loading: { readonly done: Promise<void>; readonly stop: () => void } | undefined;
}

const sizeAt = (level: number): number => 360 / 2 ** level;

const keyOf = ({ level, x, y }: Place): string => `${level}/${x}/${y}`;

/** The place of a larger level that has another one in it. */
const placeAround = ({ level, x, y }: Place, larger: number): Place => {
  const scale = 2 ** (level - larger);
  return { level: larger, x: Math.floor(x / scale), y: Math.floor(y / scale) };
};

/** Rows start at the south pole. The only cell of the first level is as high as the world. */
function boxOf({ level, x, y }: Place): Box {
  const size = sizeAt(level);
  const south = y * size - 90;
  return [x * size - 180, south, (x + 1) * size - 180, Math.min(south + size, 90)];
}

function requestFor(place: Place): Pick<FeatureRequest, "box" | "detail"> {
  const box = boxOf(place);
  const size = sizeAt(place.level);
  const middle = ((box[1] + box[3]) / 2) * (Math.PI / 180);
  return {
    box,
    // Half a pixel. Most maps are stretched away from the equator.
    detail: (size / CELL_SIZE / 2) * Math.cos(middle),
  };
}

/** The numbers of the cells between two places, which are at least one. */
function numbersIn(from: number, to: number, size: number): readonly number[] {
  const first = Math.floor(from / size);
  return Array.from(
    { length: Math.max(1, Math.ceil(to / size) - first) },
    (_, index) => first + index,
  );
}

/** The level whose cells have at most so many pixels as they may have. */
const levelFor = (resolution: number): number => {
  const level = Math.ceil(Math.log2(360 / (CELL_SIZE * resolution)) - ROUNDING);
  return Math.max(0, Math.min(MAX_LEVEL, level));
};

/** How far a latitude is from the south pole. */
const fromPole = (lat: number): number => Math.max(0, Math.min(180, lat + 90));

/** The cells of a view that is equally large everywhere. */
function placesOnMap(view: FeatureView, level = levelFor(view.resolution)): readonly Place[] {
  const [west, south, east, north] = view.box;
  const size = sizeAt(level);
  const columns = 2 ** level;
  const rows = numbersIn(fromPole(south), fromPole(north), size).filter((y) => y * size < 180);
  const around = new Set(
    numbersIn(west + 180, east + 180, size).map((x) => ((x % columns) + columns) % columns),
  );
  if (rows.length * around.size > MAX_CELLS) {
    return placesOnMap(view, level - 1);
  }
  return rows.flatMap((y) => [...around].map((x) => ({ level, x, y })));
}

/** The four parts of a cell, without those beyond the north pole. */
function partsOf({ level, x, y }: Place): readonly Place[] {
  const next = level + 1;
  return [0, 1]
    .flatMap((up) => [0, 1].map((right) => ({ level: next, x: 2 * x + right, y: 2 * y + up })))
    .filter((part) => part.y * sizeAt(next) < 180);
}

/**
 * The cells of a view that has close and distant places. Each is divided until it has no more pixels than
 * it may have.
 *
 * @param coarser - How many times larger to take the pixels, when there would be too many cells.
 */
function placesInDepth(view: PerspectiveView, coarser = 1): readonly Place[] {
  const { resolutionIn, isShownAt = () => true } = view;
  const found: Place[] = [];
  let count = 0;
  const visit = (place: Place): void => {
    const resolution = count > MAX_CELLS ? undefined : resolutionIn(boxOf(place));
    // It is false for what is not a number, too.
    if (resolution === undefined || !(resolution > 0)) {
      return;
    }
    if (place.level < levelFor(resolution * coarser)) {
      partsOf(place).forEach(visit);
      return;
    }
    count += 1;
    if (isShownAt(resolution)) {
      found.push(place);
    }
  };
  visit({ level: 0, x: 0, y: 0 });
  return count > MAX_CELLS ? placesInDepth(view, coarser * 2) : found;
}

/** The cells that a view needs. */
const placesIn = (view: FeatureView | PerspectiveView): readonly Place[] =>
  "box" in view ? placesOnMap(view) : placesInDepth(view);

/** Whether two places have something in common. */
function isSharing(one: Place, other: Place): boolean {
  const level = Math.min(one.level, other.level);
  const [a, b] = [placeAround(one, level), placeAround(other, level)];
  return a.x === b.x && a.y === b.y;
}

/**
 * Loads the features of a source for what a map shows, and keeps them.
 *
 * The world is in parts, whose size depends on how far away the map is. Each is loaded once. What is not
 * needed any more is stopped, and forgotten after a while.
 *
 * @typeParam F - The features of the source.
 *
 * @example
 * ```ts
 * import { FeatureStore } from "@mapez/client-core";
 *
 * const store = new FeatureStore(source, { onChange: () => draw(store.within(view)) });
 * const view = { box: [4, 51, 6, 53], resolution: 0.005 } as const;
 * await store.load(view);
 * ```
 */
export class FeatureStore<F extends ShapeFeature = ShapeFeature> {
  readonly #source: FeatureSource<F>;
  readonly #maxFeatures: number;
  readonly #onChange: (() => void) | undefined;
  /** Those that were needed last are at the end. */
  readonly #cells = new Map<string, Cell<F>>();

  /**
   * @param source - Where the features are from.
   * @param options - How many to load, and whom to tell.
   */
  constructor(
    source: FeatureSource<F>,
    { maxFeatures = 5000, onChange }: FeatureStoreOptions = {},
  ) {
    this.#source = source;
    this.#maxFeatures = maxFeatures;
    this.#onChange = onChange;
  }

  /**
   * Loads what a map shows, as far as it is not there yet. What only the last view needed is stopped.
   *
   * @param view - What the map shows.
   * @returns A promise for when all is there, or has been stopped.
   * @throws The error of the source. The promise is rejected. The next call tries again.
   */
  async load(view: FeatureView | PerspectiveView): Promise<void> {
    const needed = placesIn(view).filter((place) => !this.#isInLarger(place));
    const keys = new Set(needed.map(keyOf));
    for (const [key, cell] of this.#cells) {
      if (!keys.has(key)) {
        cell.loading?.stop();
      }
    }
    const loading = needed.map((place) => this.#load(place));
    this.#forget();
    await Promise.all(loading);
  }

  /** Stops all that is loading. What is there stays. */
  stop(): void {
    for (const { loading } of this.#cells.values()) {
      loading?.stop();
    }
  }

  /**
   * What there is for a part of the map. As long as not all is loaded, this has what is known from other
   * zooms too. Of a feature that is there with more and with fewer details, it has the one with more.
   *
   * @param view - What the map shows.
   * @returns The features, each one once. Those whose id is a number are in the order of it, so that
   * the same one is always on top.
   */
  within(view: FeatureView | PerspectiveView): readonly F[] {
    const places = placesIn(view);
    const own = places.flatMap((place) => this.#cells.get(keyOf(place)) ?? []);
    own.sort((one, other) => other.place.level - one.place.level);
    const isLoaded = own.length === places.length && own.every(({ state }) => state !== "some");
    const found = new Map<unknown, F>();
    for (const { features } of isLoaded ? own : this.#closestTo(places)) {
      for (const [key, feature] of features) {
        if (!found.has(key)) {
          found.set(key, feature);
        }
      }
    }
    const features = [...found.values()];
    features.sort(({ id: one }, { id: other }) =>
      typeof one === "number" && typeof other === "number" ? one - other : 0,
    );
    return features;
  }

  /** All that is known of some places, where that of the closest level is first. */
  #closestTo(places: readonly Place[]): readonly Cell<F>[] {
    const cells = [...this.#cells.values()].map((cell) => ({
      cell,
      level: cell.place.level,
      distance: Math.min(
        ...places
          .filter((place) => isSharing(cell.place, place))
          .map(({ level }) => Math.abs(cell.place.level - level)),
      ),
    }));
    cells.sort((one, other) => one.distance - other.distance || other.level - one.level);
    return cells.flatMap(({ cell, distance }) => (distance === Infinity ? [] : [cell]));
  }

  /**
   * Whether the source has more features for a part of the map than `maxFeatures` allows.
   *
   * @param view - What the map shows.
   * @returns Whether some are missing for that reason.
   */
  hasMore(view: FeatureView | PerspectiveView): boolean {
    return placesIn(view).some((place) => this.#cells.get(keyOf(place))?.state === "full");
  }

  /** Whether a larger cell has all that there is at a place. */
  #isInLarger(place: Place): boolean {
    return (
      !this.#source.isSimplified &&
      Array.from({ length: place.level }, (_, level) => keyOf(placeAround(place, level))).some(
        (key) => this.#cells.get(key)?.state === "whole",
      )
    );
  }

  #load(place: Place): Promise<void> | undefined {
    const key = keyOf(place);
    const cell: Cell<F> = this.#cells.get(key) ?? {
      place,
      features: new Map(),
      state: "some",
      loading: undefined,
    };
    // It is the last one now.
    this.#cells.delete(key);
    this.#cells.set(key, cell);
    if (cell.state === "some" && !cell.loading) {
      const controller = new AbortController();
      const stop = (): void => {
        controller.abort();
        cell.loading = undefined;
      };
      const done = this.#fill(cell, controller.signal, stop);
      cell.loading = { done, stop };
    }
    return cell.loading?.done;
  }

  async #fill(cell: Cell<F>, signal: AbortSignal, stop: () => void): Promise<void> {
    let count = 0;
    try {
      for await (const page of this.#source.load({ ...requestFor(cell.place), signal })) {
        if (signal.aborted) {
          return;
        }
        // Only now it is known that there are more.
        if (count >= this.#maxFeatures) {
          cell.state = "full";
          stop();
          return;
        }
        for (const feature of page) {
          cell.features.set(feature.id ?? feature, feature);
        }
        count += page.length;
        this.#onChange?.();
      }
      // A source can also end because it was stopped.
      if (!signal.aborted) {
        cell.state = "whole";
        cell.loading = undefined;
      }
    } catch (error) {
      if (!signal.aborted) {
        cell.loading = undefined;
        throw error;
      }
    }
  }

  #forget(): void {
    const old = [...this.#cells.keys()].slice(0, -KEPT_CELLS);
    for (const key of old) {
      this.#cells.delete(key);
    }
  }
}
