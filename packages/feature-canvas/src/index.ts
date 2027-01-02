/**
 * Draws points, lines and areas on a canvas, and finds the one under the pointer, for any map library.
 *
 * @packageDocumentation
 * @module @mapez/feature-canvas
 */
export { FeatureCanvas } from "./internal/feature-canvas.js";
export { SourceCanvas } from "./internal/source-canvas.js";
export type {
  DrawOptions,
  FeatureCanvasOptions,
  FeatureContext,
  LineProjector,
  PixelArea,
  PixelBox,
  PixelPath,
  ShownFeatures,
  SourceCanvasOptions,
} from "./types.js";
