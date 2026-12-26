/** What the page, the server plugin and the layer plugins agree on about a view. */
import type { CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";

/** The name of the CRS whose coordinates are the pixels of the screen. */
export const SCREEN = "SCREEN";

/** Tells a layer plugin where the camera is. It is sent just before the image is asked for. */
export interface ViewMessage {
  readonly type: "view";
  readonly camera: CesiumWorkerViewport;
}
