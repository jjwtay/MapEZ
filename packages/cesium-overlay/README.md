# @mapez/cesium-overlay

A canvas over the whole view of a [CesiumJS](https://cesium.com/platform/cesiumjs/) viewer. You give it a function that draws an image for a camera, for example in a web worker. It hides the canvas when the camera moves, cancels a drawing that is not needed any more, and asks for a new one when the camera has been still for a moment.

## Install

```sh
npm install @mapez/cesium-overlay @mapez/mapi-cesium-worker
```

It has no dependency on `cesium`. The viewer on your page should use Cesium 1.121 or later.

## Usage

```ts
import { CesiumOverlay } from "@mapez/cesium-overlay";
import { CesiumWorkerMapi } from "@mapez/mapi-cesium-worker";
import { Viewer } from "cesium";

const viewer = new Viewer("cesiumContainer");
const overlay = new CesiumOverlay(viewer, {
  draw: async (camera, { pixelRatio }) => {
    const canvas = new OffscreenCanvas(camera.width * pixelRatio, camera.height * pixelRatio);
    const context = canvas.getContext("2d")!;
    context.scale(pixelRatio, pixelRatio);
    const mapi = new CesiumWorkerMapi(camera);
    const { x, y } = mapi.latLngAltToContainerPoint({ lat: 27.9881, lng: 86.925, alt: 8848 });
    context.fillText("Mount Everest", x, y);
    return canvas.transferToImageBitmap();
  },
});
```

`draw` gets the camera as plain data, so you can send it to a worker as it is and draw there. Its `signal` is aborted when the image is not needed any more.

Call `overlay.redraw()` after what you draw has changed, and `overlay.destroy()` when you are done. `overlay.canvas` is the canvas itself, for example to set its opacity.

## Options

| Option            | Default         | Description                                                                                                                                  |
| ----------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `draw`            |                 | `(camera, { pixelRatio, signal }) => Promise<ImageBitmap \| undefined>`. Give `undefined` when there is nothing to draw.                     |
| `hideWhileMoving` | `true`          | Whether the canvas is hidden while the camera moves. Otherwise the last image stays where it is on the screen. You can also change it later. |
| `delay`           | `150`           | How long the camera has to be still before the next image is drawn, in milliseconds.                                                         |
| `onError`         | `console.error` | Is called with the error of a drawing that failed. The canvas is hidden then, so that an old image never stays over a new view.              |

## Behaviour

- The canvas is always on top. Terrain, buildings and entities of Cesium never hide what is on it.
- The canvas ignores the pointer, so the map works as before.
- Only the 3D scene mode with a perspective camera is supported. In other modes the canvas is hidden.
- It works with `requestRenderMode` of Cesium.
