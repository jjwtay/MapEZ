import type { Scene } from "cesium";

/**
 * The part of a CesiumJS `Viewer` that {@link CesiumMapi} uses. Any `Viewer`
 * or `CesiumWidget` satisfies it.
 */
export interface CesiumViewerLike {
  /** The viewer's scene, used for its `cartesianToCanvasCoordinates`. */
  readonly scene: Pick<Scene, "cartesianToCanvasCoordinates">;
}
