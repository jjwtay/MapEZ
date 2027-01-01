import type { FeatureStyle, ShapeFeature } from "@mapez/client-core";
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

/** The options of a {@link FeatureCanvas}. */
export interface FeatureCanvasOptions {
  /** Is called when a picture has been loaded. Draw again then. */
  readonly onChange?: (() => void) | undefined;
}

/**
 * How to draw features.
 *
 * @typeParam F - The features.
 */
export interface DrawOptions<F extends ShapeFeature = ShapeFeature> {
  /** Says where a place is on the canvas. A place that it gives `NaN` for is left out. */
  readonly mapi: Mapi;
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
   * again beyond 180 degrees. `[0, 1]` is for the world and the one to the east of it.
   *
   * @defaultValue `[0]`
   */
  readonly turns?: readonly number[] | undefined;
}
