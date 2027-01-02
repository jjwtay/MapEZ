# @mapez/client-core

What the clients of map servers share: the features that a server has at a place, and the numbers that describe a map. It knows no map library, so it works with Leaflet, CesiumJS and any other.

The clients are [`@mapez/wms-client`](https://jjwtay.github.io/MapEZ/packages/wms-client), [`@mapez/wmts-client`](https://jjwtay.github.io/MapEZ/packages/wmts-client) and [`@mapez/arcgis-client`](https://jjwtay.github.io/MapEZ/packages/arcgis-client). The guide [Map servers in any map library](https://jjwtay.github.io/MapEZ/guide/map-servers) has an example with CesiumJS.

## Install

```sh
npm install @mapez/client-core
```

## Features

Each client gives what a server has at a place as a list of `LayerFeature`, whatever the server answers:

| Property     | What it is                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| `layer`      | The layer that it is of, as far as the answer says                                                      |
| `id`         | Its id, if it has one                                                                                   |
| `properties` | What the server says about it, by name                                                                  |
| `source`     | The feature as the server gave it. Its geometry is there, often in the reference system of the question |

## Features with a shape

A `ShapeFeature` is a `LayerFeature` with a `geometry` in degrees, like that of GeoJSON. A `FeatureStore` loads those that a map shows, and keeps them:

```ts
import { FeatureStore } from "@mapez/client-core";

const store = new FeatureStore(source, { onChange: () => draw(store.within(view)) });

const view = { box: [4, 51, 6, 53], resolution: 0.005 } as const; // degrees, and those of a pixel
await store.load(view); // again each time that the map has moved
```

- **The world is in parts,** which are smaller the closer the map is. Each one is loaded once, and only as far as the map shows it. What is not needed any more is stopped.
- **`within(view)`** has what there is, also while the rest is on its way: then it has what is known from other zooms.
- **A view to the horizon** has near and far places, with pixels of different sizes. Give a `PerspectiveView` then: its `resolutionIn(box)` says how large a pixel is in a part of the world, or `undefined` where nothing of it is seen. Far away, the parts are larger, so there are at most 64.
- **`maxFeatures`** is the limit for a part, `5000` by default. `hasMore(view)` says whether it was too low.

The `source` is a `FeatureSource`. `ArcGISFeatures` of [`@mapez/arcgis-client`](https://jjwtay.github.io/MapEZ/packages/arcgis-client) is one. One of your own loads the features in a box, in one or more pages:

```ts
import type { FeatureSource } from "@mapez/client-core";

const source: FeatureSource = {
  isSimplified: false, // true when it uses `detail`, to load again for a closer zoom
  async *load({ box, signal }) {
    const response = await fetch(`/trees?box=${box.join()}`, { signal });
    yield await response.json();
  },
};
```

[`@mapez/feature-canvas`](https://jjwtay.github.io/MapEZ/packages/feature-canvas) draws features on any map, each with a `FeatureStyle`, and says which one is under the pointer. Its `SourceCanvas` has a store in it.

## Places

A place is `{ lat, lng, alt? }`, as in [`@mapez/mapi`](https://jjwtay.github.io/MapEZ/packages/mapi). Servers want it in the units of a reference system, with x first:

```ts
import { imageAround, pointIn } from "@mapez/client-core";

const crs = "EPSG:3857";
const point = pointIn(crs, { lat: 52, lng: 5 }); // [556597.45, 6800125.45]

// What an ArcGIS service wants to know: the place, and how large a pixel is there.
const place = { crs, point, resolution: 10 };

// What a WMS wants to know: a small image of the map, with the place in its middle.
const image = imageAround(place);
```

- **`pointIn` knows web mercator and degrees,** which need no projection library. For any other system, convert the place yourself, such as with `Proj4Projection` of [`@mapez/mapi-proj4`](https://jjwtay.github.io/MapEZ/packages/mapi-proj4).
- **`resolution`** is how many units of the system a pixel of the map has.

## Tiles

Ready-made tiles only fit to a map that has tiles of the same size at the same places. A `MapGrid` describes what a map has: `WEB_MERCATOR` for most, `DEGREES` for those in `EPSG:4326`, or one of `mapGrid` for a national grid:

```ts
import { mapGrid } from "@mapez/client-core";

const dutch = mapGrid({
  crs: "EPSG:28992",
  corner: [-285401.92, 903401.92],
  resolution: 3440.64, // at zoom 0, and half of it at each next one
});
```

The clients then find the tiles for it. `fittingGrid` and `fittingTiles` do that for grids of your own, such as those of `@wmts-ts/grid`, and `misfit` says why there are none:

```ts
import { fittingGrid, misfit, WEB_MERCATOR } from "@mapez/client-core";

const found = fittingGrid(WEB_MERCATOR, grids);
if (!found) {
  throw misfit(WEB_MERCATOR, "roads", grids);
}
const tile = found.tiles.tileOf({ x: 4, y: 2, z: 3 }); // { level, column, row }, or undefined
```

For a map library that has several grids, give `misfit` a list of them.

Servers round their numbers, and have names of their own for the zooms, so the grids are compared by the sizes of their pixels and the places of their corners.
