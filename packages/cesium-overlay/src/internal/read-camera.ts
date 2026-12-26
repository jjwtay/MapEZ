import { getCesiumWorkerViewport, type CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";
import type { CesiumOverlayViewer } from "../types.js";

/** `SceneMode.SCENE3D` of Cesium. */
const SCENE3D = 3;

/** The camera of a viewer, or `undefined` when an image cannot be drawn for it. */
export function readCamera({ scene }: CesiumOverlayViewer): CesiumWorkerViewport | undefined {
  const { canvas, camera, mode } = scene;
  const isDrawable =
    mode === SCENE3D &&
    "fov" in camera.frustum &&
    canvas.clientWidth > 0 &&
    canvas.clientHeight > 0;
  return isDrawable ? getCesiumWorkerViewport({ scene }) : undefined;
}
