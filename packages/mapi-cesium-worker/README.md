# @mapez/mapi-cesium-worker

A `Mapi` implementation that reproduces a [CesiumJS](https://cesium.com/platform/cesiumjs/) camera's projection without a `Viewer`, `Scene` or WebGL, so it can run in a web worker. It builds a Cesium `PerspectiveFrustum` and view matrix from plain viewport data that you send from the main thread.

## Install

```sh
npm install @mapez/mapi-cesium-worker cesium
```

`cesium` (1.121 or later) is a peer dependency.

## Usage

The worker cannot see the viewer, so you keep it in sync. On the main thread, read the viewport with `getCesiumWorkerViewport` whenever the camera moves or the canvas resizes, and post it to the worker:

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

In the worker, create a `CesiumWorkerMapi` from the first viewport and update it with `setViewport`:

```ts
// worker.ts
import { CesiumWorkerMapi, type CesiumWorkerViewport } from "@mapez/mapi-cesium-worker";

let mapi: CesiumWorkerMapi | undefined;

self.onmessage = (event: MessageEvent<CesiumWorkerViewport>) => {
  if (mapi) mapi.setViewport(event.data);
  else mapi = new CesiumWorkerMapi(event.data);

  const point = mapi.latLngAltToContainerPoint({ lat: 27.9881, lng: 86.925, alt: 8848 });
};
```

`postRender` fires every frame. To send less, post only when `viewer.camera.changed` fires (with a small `percentageChanged`) or the canvas resizes.

## Viewport

`CesiumWorkerViewport` is plain data, so it survives `postMessage`. You can also build one yourself:

| Field                                  | Source on the main thread                                              |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `position`, `direction`, `up`, `right` | `camera.positionWC`, `directionWC`, `upWC`, `rightWC` as `{ x, y, z }` |
| `fov`, `near`, `far`                   | `camera.frustum` (a `PerspectiveFrustum`)                              |
| `width`, `height`                      | `scene.canvas.clientWidth`, `clientHeight`                             |

## Behaviour

- Only 3D scene mode with a perspective camera is supported. `getCesiumWorkerViewport` throws for an orthographic frustum.
- Positions are placed on the default ellipsoid (WGS 84 unless changed). `alt` is the height in metres above it, defaulting to 0.
- Positions behind the camera give `NaN` coordinates. Positions on the far side of the globe are still projected.
- It uses the same camera maths as Cesium (`Matrix4.computeView` and `PerspectiveFrustum`), so results should equal `CesiumMapi` from `@mapez/mapi-cesium` for the same camera, in CSS pixels relative to the canvas. Frustum `xOffset` and `yOffset` are not carried in the viewport and are ignored.
- The constructor and `setViewport` throw a `RangeError` for an invalid viewport. A failed `setViewport` keeps the previous viewport.
