# @mapez/mapi-cesium-worker

A `Mapi` implementation that reproduces a [CesiumJS](https://cesium.com/platform/cesiumjs/) camera's projection without a `Viewer`, `Scene` or WebGL, so it can run in a web worker. It has the maths of the camera itself, and needs only plain viewport data that you send from the main thread. It does not load Cesium, so the worker stays small.

## Install

```sh
npm install @mapez/mapi-cesium-worker
```

It has no dependency on `cesium`. The viewer on your page should use Cesium 1.121 or later.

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

## Many points

Finding where a point is in the world is the slow part, and does not depend on the camera. For many points, do it once with `preparePoints`, and project them all with `projectPoints` for each new camera:

```ts
import { CesiumWorkerMapi, preparePoints } from "@mapez/mapi-cesium-worker";

// Longitude, latitude and altitude, one point after another.
const points = preparePoints([-0.1278, 51.5074, 0, 86.925, 27.9881, 8848]);
const pixels = new Float32Array((points.length / 3) * 2);

mapi.projectPoints(points, pixels); // x, y, x, y
```

## The horizon, and behind the camera

- `mapi.isBeyondHorizon({ lat, lng, alt })` tells whether the globe hides a position. Something high can be seen where the ground below it cannot. Terrain is not taken into account.
- `mapi.depthOf({ lat, lng, alt })` is the distance in front of the camera in metres, and negative behind it. Use it to find where to cut a shape that is partly behind the camera.

## Another ellipsoid

Positions are placed on WGS 84. For another globe, give its radii, both to the mapi and to `preparePoints`:

```ts
const options = { ellipsoid: { x: 1_737_400, y: 1_737_400, z: 1_737_400 } }; // the moon
const mapi = new CesiumWorkerMapi(viewport, options);
const points = preparePoints(lngLatAlts, options);
```

## Viewport

`CesiumWorkerViewport` is plain data, so it survives `postMessage`. You can also build one yourself:

| Field                                  | Source on the main thread                                              |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `position`, `direction`, `up`, `right` | `camera.positionWC`, `directionWC`, `upWC`, `rightWC` as `{ x, y, z }` |
| `fov`, `near`, `far`                   | `camera.frustum` (a `PerspectiveFrustum`)                              |
| `width`, `height`                      | `scene.canvas.clientWidth`, `clientHeight`                             |

## Behaviour

- Only 3D scene mode with a perspective camera is supported. `getCesiumWorkerViewport` throws for an orthographic frustum.
- Positions are placed on WGS 84, or on the `ellipsoid` of the options. A change of `Ellipsoid.default` in Cesium has no effect here. `alt` is the height in metres above it, defaulting to 0.
- Positions behind the camera give `NaN` coordinates. Positions on the far side of the globe are still projected; `isBeyondHorizon` tells them apart.
- Its results are tested against those of Cesium, so they should equal `CesiumMapi` from `@mapez/mapi-cesium` for the same camera, in CSS pixels relative to the canvas. Frustum `xOffset` and `yOffset` are not carried in the viewport and are ignored.
- The constructor and `setViewport` throw a `RangeError` for an invalid viewport. A failed `setViewport` keeps the previous viewport.
