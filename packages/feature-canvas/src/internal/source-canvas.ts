import {
  FeatureStore,
  type FeatureView,
  type PerspectiveView,
  type ShapeFeature,
} from "@mapez/client-core";
import type { ContainerPoint } from "@mapez/mapi";
import type { DrawOptions, FeatureContext, ShownFeatures, SourceCanvasOptions } from "../types.js";
import { FeatureCanvas } from "./feature-canvas.js";

/** As many as a `FeatureStore` has by default. */
const MAX_FEATURES = 5000;

/** Features along with what has been loaded of them. */
interface Loaded<F extends ShapeFeature> extends ShownFeatures<F> {
  readonly store: FeatureStore<F>;
}

/** Whether two views show the same. Those with a function do only if they are the same object. */
const isSameView = (
  one: FeatureView | PerspectiveView,
  other: FeatureView | PerspectiveView,
): boolean =>
  one === other ||
  ("box" in one &&
    "box" in other &&
    one.resolution === other.resolution &&
    one.box.every((value, index) => value === other.box[index]));

/**
 * Loads the features of a source, such as a layer on a server, as far as a map shows them, and draws them
 * on a canvas. It is a {@link FeatureCanvas} that looks after its features itself.
 *
 * Call `load` when the map has moved, and `draw` whenever `onChange` is called or the map has moved.
 *
 * @typeParam F - The features.
 *
 * @example
 * ```ts
 * import { SourceCanvas } from "@mapez/feature-canvas";
 *
 * const roads = new SourceCanvas({ onChange: redraw });
 * roads.show({ source, styleOf: () => ({ stroke: "gray", width: 3 }) });
 *
 * function redraw(): void {
 *   const view = { box: [4, 51, 6, 53], resolution: 0.005 } as const;
 *   void roads.load(view);
 *   context.clearRect(0, 0, canvas.width, canvas.height);
 *   roads.draw(context, view, { mapi, area: [0, 0, canvas.width, canvas.height] });
 * }
 * ```
 */
export class SourceCanvas<F extends ShapeFeature = ShapeFeature> {
  readonly #options: SourceCanvasOptions;
  readonly #canvas: FeatureCanvas<F>;
  #shown: Loaded<F> | undefined;
  /** Takes the place of what is shown once it is there. */
  #next: Loaded<F> | undefined;
  /** What was asked for last, to ask for it only once. */
  #asked: { readonly of: Loaded<F>; readonly view: FeatureView | PerspectiveView } | undefined;
  /** Those that did not get all of their features. It is told once. */
  readonly #told = new WeakSet<Loaded<F>>();

  /**
   * @param options - Whom to tell what happens.
   */
  constructor(options: SourceCanvasOptions = {}) {
    this.#options = options;
    this.#canvas = new FeatureCanvas({ onChange: () => this.#change() });
  }

  #change(): void {
    this.#options.onChange?.();
  }

  #fail(error: unknown): void {
    const { onError = (one: unknown) => console.error(one) } = this.#options;
    onError(error);
  }

  /**
   * Shows other features. The old ones stay until the new ones are loaded for the next view.
   *
   * @param features - The features, or `undefined` for none at once.
   */
  show(features: ShownFeatures<F> | undefined): void {
    this.stop();
    this.#next = features && {
      ...features,
      store: new FeatureStore(features.source, {
        maxFeatures: features.maxFeatures,
        onChange: () => this.#change(),
      }),
    };
    if (!features || !this.#shown) {
      this.#shown = this.#next;
      this.#next = undefined;
    }
    this.#change();
  }

  /** Stops what is being loaded. What is there stays. */
  stop(): void {
    this.#shown?.store.stop();
    this.#next?.store.stop();
    this.#asked = undefined;
  }

  /**
   * Loads what is missing for a view, unless it was the last one that it has loaded. What only the one
   * before needed is stopped. Errors go to `onError`.
   *
   * @param view - What the map shows.
   * @returns A promise for when it is done. It is never rejected.
   */
  async load(view: FeatureView | PerspectiveView): Promise<void> {
    const features = this.#next ?? this.#shown;
    if (!features || (this.#asked?.of === features && isSameView(this.#asked.view, view))) {
      return;
    }
    const asked = { of: features, view };
    this.#asked = asked;
    this.#options.onLoading?.();
    try {
      await features.store.load(view);
    } catch (error) {
      if (this.#asked === asked) {
        this.#fail(error);
      }
      return;
    }
    if (this.#asked !== asked) {
      return;
    }
    if (this.#next === features) {
      this.#shown = features;
      this.#next = undefined;
      this.#change();
    }
    if (features.store.hasMore(view) && !this.#told.has(features)) {
      this.#told.add(features);
      this.#fail(
        new Error(
          `There are more than ${features.maxFeatures ?? MAX_FEATURES} features in a part of the map, and not all are shown. Show the layer only from a higher zoom on, filter it, or set a higher maxFeatures`,
        ),
      );
    }
    this.#options.onLoad?.();
  }

  /**
   * Draws the features that are there. It does not clear the canvas.
   *
   * @param context - What to draw with, as for {@link FeatureCanvas.draw}.
   * @param view - What the map shows, or `undefined` to show nothing.
   * @param options - Where to draw.
   */
  draw(
    context: FeatureContext,
    view: FeatureView | PerspectiveView | undefined,
    options: Pick<DrawOptions, "mapi" | "area" | "turns">,
  ): void {
    const features = view ? (this.#shown?.store.within(view) ?? []) : [];
    this.#canvas.draw(context, features, { ...options, styleOf: this.#shown?.styleOf });
  }

  /**
   * The features at a place of the last drawing, as {@link FeatureCanvas.featuresAt} has them.
   *
   * @param point - The place, in the pixels of the `mapi`.
   * @param tolerance - How far from a point or a line it can be, in pixels. By default `3`.
   * @returns The features, the topmost first. An empty list is for none.
   */
  featuresAt(point: ContainerPoint, tolerance?: number): readonly F[] {
    return this.#canvas.featuresAt(point, tolerance);
  }
}
