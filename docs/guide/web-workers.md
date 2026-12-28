# Projecting in a web worker

Projecting thousands of positions every frame can slow the main thread. `CesiumWorkerMapi` from `@mapez/mapi-cesium-worker` reproduces a CesiumJS camera's projection inside a web worker, with no `Viewer`, `Scene` or WebGL. It does not load Cesium in the worker.

A worker cannot see the viewer, so you keep it in sync by posting the camera and canvas size to it.

## 1. Send the viewport from the main thread

`getCesiumWorkerViewport` reads a viewer's camera and canvas into a `CesiumWorkerViewport`. It is plain data, so it survives `postMessage`.

```ts
// main.ts
import { Viewer } from "cesium";
import { getCesiumWorkerViewport } from "@mapez/mapi-cesium-worker";

const viewer = new Viewer("cesiumContainer");
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

viewer.scene.postRender.addEventListener(() => {
  worker.postMessage(getCesiumWorkerViewport(viewer));
});
```

`postRender` fires every frame. To send less often, post when `viewer.camera.changed` fires (lower `viewer.camera.percentageChanged` to make it more sensitive) and when the canvas resizes.

## 2. Project in the worker

Create a `CesiumWorkerMapi` from the first viewport, then call `setViewport` with each later one:

```ts
// worker.ts
import { CesiumWorkerMapi, type CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";

let mapi: CesiumWorkerMapi | undefined;

self.onmessage = (event: MessageEvent<CesiumWorkerViewport>) => {
  if (mapi) mapi.setViewport(event.data);
  else mapi = new CesiumWorkerMapi(event.data);

  const points = positions.map(mapi.latLngAltToContainerPoint);
  self.postMessage(points);
};
```

For many positions, prepare them once and project them all at once, which is much faster:

```ts
import { preparePoints } from "@mapez/mapi-cesium-worker";

const points = preparePoints(lngLatAlts); // [lng, lat, alt, lng, lat, alt, …]
const pixels = new Float32Array((points.length / 3) * 2);

mapi.projectPoints(points, pixels); // for each new viewport
```

`CesiumWorkerMapi` implements `Mapi`, so code written against the interface runs unchanged in the worker.

## 3. Show an image from the worker

When the worker draws an image instead of sending points, [`@mapez/cesium-overlay`](/packages/cesium-overlay) can show it over the viewer. It sends the camera when it is needed, so you do not have to listen to `postRender`.

## Limitations

- Only 3D scene mode with a perspective camera is supported. `getCesiumWorkerViewport` throws for an orthographic frustum.
- The viewport does not carry a frustum's `xOffset` or `yOffset`.
- Positions behind the camera give `NaN` coordinates. Positions on the far side of the globe are still projected, as with `CesiumMapi`. Use `isBeyondHorizon` to leave them out.
- Results reflect the last viewport posted, so they can lag the screen by a frame.
