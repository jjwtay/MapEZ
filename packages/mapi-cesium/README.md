# @mapez/mapi-cesium

A `Mapi` implementation backed by a [CesiumJS](https://cesium.com/platform/cesiumjs/) viewer, for use on the main thread. To project in a web worker, use `@mapez/mapi-cesium-worker`.

## Install

```sh
npm install @mapez/mapi-cesium cesium
```

`cesium` (1.121 or later) is a peer dependency.

## Usage

```ts
import { Viewer } from "cesium";
import { CesiumMapi } from "@mapez/mapi-cesium";

const viewer = new Viewer("cesiumContainer");
const mapi = new CesiumMapi(viewer); // a CesiumWidget works too

mapi.latLngAltToContainerPoint({ lat: 27.9881, lng: 86.925, alt: 8848 });
```

- Positions are placed on the default ellipsoid (WGS 84 unless changed). `alt` is the height in metres above it, defaulting to 0.
- Each call uses the scene's current camera via `scene.cartesianToCanvasCoordinates`, so one `CesiumMapi` stays correct as the camera moves.
- The result is in CSS pixels relative to the viewer's canvas.
- When Cesium cannot project a position, both coordinates are `NaN`. Positions on the far side of the globe are still projected, because Cesium does not test them for occlusion.
