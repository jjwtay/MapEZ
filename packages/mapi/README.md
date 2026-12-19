# @mapez/mapi

The map-library-agnostic interface that every `@mapez/mapi-*` package implements. Write your overlay, marker or label code once against `Mapi`, then plug in whichever map you use.

This package contains only TypeScript types. It has no runtime code.

## Install

```sh
npm install @mapez/mapi
```

## API

```ts
interface LatLngAlt {
  readonly lat: number; // degrees
  readonly lng: number; // degrees
  readonly alt?: number; // metres above the WGS 84 ellipsoid, default 0
}

interface ContainerPoint {
  readonly x: number; // pixels from the container's left edge
  readonly y: number; // pixels from the container's top edge
}

interface Mapi {
  readonly latLngAltToContainerPoint: (latLngAlt: LatLngAlt) => ContainerPoint;
}
```

When a position cannot be projected, such as one behind a 3D camera, implementations return `NaN` coordinates rather than throwing.

## Usage

```ts
import type { Mapi } from "@mapez/mapi";

export function placeMarker(mapi: Mapi, marker: HTMLElement): void {
  const { x, y } = mapi.latLngAltToContainerPoint({ lat: 51.5074, lng: -0.1278 });
  marker.style.transform = `translate(${x}px, ${y}px)`;
}
```

## Implementations

| Package                     | Class              | Backed by                                  |
| --------------------------- | ------------------ | ------------------------------------------ |
| `@mapez/mapi-proj4`         | `Proj4Mapi`        | proj4js and a viewport's bounds and size   |
| `@mapez/mapi-leaflet`       | `LeafletMapi`      | a Leaflet map                              |
| `@mapez/mapi-cesium`        | `CesiumMapi`       | a CesiumJS viewer                          |
| `@mapez/mapi-cesium-worker` | `CesiumWorkerMapi` | CesiumJS camera maths, inside a web worker |
