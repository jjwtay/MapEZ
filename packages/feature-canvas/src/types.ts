import type {
  FeatureSource,
  FeatureStyle,
  GeometryPosition,
  ShapeFeature,
} from "@mapez/client-core";
import type { Mapi } from "@mapez/mapi";

/**
 * What is needed of the context of a canvas. That of a `<canvas>` and that of an `OffscreenCanvas` both
 * have it.
 */
export type FeatureContext = Pick<
  CanvasRenderingContext2D,
  | "beginPath"
  | "closePath"
  | "drawImage"
  | "ellipse"
  | "fill"
  | "fillStyle"
  | "globalAlpha"
  | "lineCap"
  | "lineJoin"
  | "lineTo"
  | "lineWidth"
  | "moveTo"
  | "restore"
  | "rotate"
  | "save"
  | "setLineDash"
  | "stroke"
  | "strokeStyle"
  | "translate"
>;

/** A part of a canvas, in pixels of the page. */
export type PixelBox = readonly [left: number, top: number, right: number, bottom: number];

/** The pixels of a line or a ring, one corner after the other: x, y, x, y. */
export type PixelPath = readonly number[];

/** What a map shows of a ring, for a {@link LineProjector}. */
export interface PixelArea {
  /** What is inside of the ring, as rings. Where the ring is out of sight, they end with what is seen. */
  readonly rings: readonly PixelPath[];
  /**
   * The parts of the ring that are seen, as lines, for its `stroke`.
   *
   * @defaultValue All edges of the `rings`
   */
  readonly edges?: readonly PixelPath[] | undefined;
}

/**
 * Says where whole lines are on the canvas, for a map where a part of a line can be out of sight, such as
 * behind the horizon of a globe. A `Mapi`, which knows only places, cannot say where a line ends there.
 */
export interface LineProjector {
  /**
   * Says where points are.
   *
   * @param points - The places.
   * @returns The pixels of those that are seen.
   */
  pointsOf(points: readonly GeometryPosition[]): PixelPath;
  /**
   * Says where a line is.
   *
   * @param line - Its corners.
   * @returns The parts of it that are seen.
   */
  linesOf(line: readonly GeometryPosition[]): readonly PixelPath[];
  /**
   * Says where an area is, or a hole in it.
   *
   * @param ring - Its corners. The last one is the first one again.
   * @returns What is seen of it.
   */
  areasOf(ring: readonly GeometryPosition[]): PixelArea;
}

/** The options of a {@link FeatureCanvas}. */
export interface FeatureCanvasOptions {
  /** Is called when a picture has been loaded. Draw again then. */
  readonly onChange?: (() => void) | undefined;
}

/** The options of a {@link SourceCanvas}. */
export interface SourceCanvasOptions {
  /** Is called when there is something new to draw. */
  readonly onChange?: (() => void) | undefined;
  /**
   * Gets the errors of the source, and one when a part of the map has too many features.
   *
   * @defaultValue `console.error`
   */
  readonly onError?: ((error: unknown) => void) | undefined;
  /** Is called when it starts to load what a view needs. */
  readonly onLoading?: (() => void) | undefined;
  /** Is called when all that the last view needs is there. */
  readonly onLoad?: (() => void) | undefined;
}

/**
 * What a {@link SourceCanvas} shows.
 *
 * @typeParam F - The features.
 */
export interface ShownFeatures<F extends ShapeFeature = ShapeFeature> {
  /** Where the features are from. */
  readonly source: FeatureSource<F>;
  /** The style of a feature, as in {@link DrawOptions}. */
  readonly styleOf?: DrawOptions<F>["styleOf"];
  /**
   * How many features to load at most for a part of the map. When there are more, some are missing.
   *
   * @defaultValue `5000`
   */
  readonly maxFeatures?: number | undefined;
}

/**
 * How to draw features.
 *
 * @typeParam F - The features.
 */
export interface DrawOptions<F extends ShapeFeature = ShapeFeature> {
  /**
   * Says where a place is on the canvas. A place that it gives `NaN` for is left out. For a globe, a
   * {@link LineProjector} can say where whole lines are.
   */
  readonly mapi: Mapi | LineProjector;
  /**
   * What the canvas shows, in the pixels of the `mapi`. What is not in it is not drawn.
   *
   * It goes on beyond the edges when the canvas is larger than the map.
   */
  readonly area: PixelBox;
  /**
   * The style of a feature, or `undefined` for one that is not drawn.
   *
   * @defaultValue `PLAIN_STYLE` of `@mapez/client-core` for all of them
   */
  readonly styleOf?: ((feature: F) => FeatureStyle | undefined) | undefined;
  /**
   * How often to go around the world for all of it that the canvas shows, for a map that shows the world
   * again beyond 180 degrees. `[0, 1]` is for the world and the one to the east of it. A
   * {@link LineProjector} has to do that itself.
   *
   * @defaultValue `[0]`
   */
  readonly turns?: readonly number[] | undefined;
}
