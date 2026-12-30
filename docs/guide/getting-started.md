# Getting started

MapEZ turns a geographic position into a pixel position inside your map's container. Code you write against the `Mapi` interface works with every implementation.

## Install

Install the interface and the implementation for your map:

::: code-group

```sh [Leaflet]
npm install @mapez/mapi @mapez/mapi-leaflet leaflet@^2.0.0-beta.6
```

```sh [CesiumJS]
npm install @mapez/mapi @mapez/mapi-cesium cesium
```

```sh [CesiumJS in a worker]
npm install @mapez/mapi @mapez/mapi-cesium-worker
```

```sh [proj4js]
npm install @mapez/mapi @mapez/mapi-proj4
```

:::

## Write code against `Mapi`

`latLngAltToContainerPoint` takes `{ lat, lng, alt? }` in degrees and metres, and returns `{ x, y }` in pixels from the container's top-left corner.

```ts
import type { Mapi } from "@mapez/mapi";

export function placeMarker(mapi: Mapi, marker: HTMLElement): void {
  const { x, y } = mapi.latLngAltToContainerPoint({ lat: 51.5074, lng: -0.1278 });
  marker.style.transform = `translate(${x}px, ${y}px)`;
}
```

When a position cannot be projected, such as one behind a 3D camera, the coordinates are `NaN`. Check with `Number.isNaN` before drawing.

## Choose an implementation

Every implementation is a class that implements `Mapi`. Its `latLngAltToContainerPoint` is bound to the instance, so you can pass it around as a plain function.

### Leaflet

```ts
import { Map } from "leaflet";
import { LeafletMapi } from "@mapez/mapi-leaflet";

const map = new Map("map", { center: [51.5074, -0.1278], zoom: 10 });
placeMarker(new LeafletMapi(map), marker);
```

### CesiumJS

```ts
import { Viewer } from "cesium";
import { CesiumMapi } from "@mapez/mapi-cesium";

const viewer = new Viewer("cesiumContainer");
placeMarker(new CesiumMapi(viewer), marker);
```

To project in a web worker instead, see [Projecting in a web worker](./web-workers).

### proj4js

`Proj4Mapi` needs no map library. Give it the viewport's geographic bounds and its size in pixels, and call `setViewport` when either changes:

```ts
import { Proj4Mapi } from "@mapez/mapi-proj4";

const mapi = new Proj4Mapi({
  bounds: { north: 51.7, south: 51.3, east: 0.3, west: -0.5 },
  width: 800,
  height: 600,
});
placeMarker(mapi, marker);
```

It uses Web Mercator (`EPSG:3857`) unless you pass `projection`: a PROJ string, WKT, or the code of [a system that it knows](/packages/mapi-proj4#systems), such as `EPSG:3413` for the Arctic. In projections that wrap, such as Web Mercator, bounds may cross the antimeridian (`west` greater than `east`), and each position is placed in the copy of the world nearest the viewport. To project many positions at once, use `projectPositions` of a `Proj4Projection`, and `unproject` to go from points of the map back to degrees. See the [`@mapez/mapi-proj4` page](/packages/mapi-proj4) for details.

## Next steps

- The [package pages](/packages/mapi) describe each implementation's behaviour and errors.
- The [API reference](/api/) lists every export.
