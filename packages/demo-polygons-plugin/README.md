# @mapez/demo-polygons-plugin

A plugin of `@map-worker/core` for the page `polygons.html` of the demo of [`@mapez/leaflet-wc`](../leaflet-wc). It is not published. It draws polygons in a web worker, each with a fill and an outline of its own, and says which one is at a pixel.

```ts
import type { PolygonsContract } from "@mapez/demo-polygons-plugin";

const districts = await client.addLayer<PolygonsContract>({
  url, // that of this module
  options: {
    name: "districts",
    source: "/data/districts.bin", // or the areas themselves
    projections: { "EPSG:3857": "EPSG:3857", "EPSG:3413": "+proj=stere +lat_0=90 …" },
  },
});
await districts.request({ type: "polygons:stats" }); // what it has and did
districts.send({ type: "polygons:redraw" }); // empties the cache of the worker
```

## The data

`npm run data` downloads about 650 MB to `node_modules/.cache/mapez-demo`, and packs it into 180 MB in `packages/leaflet-wc/demo/public/data`. Neither is committed.

| File               | Polygons | Points     | From                                                                                                                           |
| ------------------ | -------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `districts.bin`    | 65,389   | 13,185,266 | [geoBoundaries](https://www.geoboundaries.org/) CGAZ ADM2, CC BY 4.0 and ODbL                                                  |
| `block-groups.bin` | 242,298  | 7,855,670  | [US Census Bureau](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html), public domain |
| `countries.json`   |          |            | [Natural Earth](https://www.naturalearthdata.com/) 1:50m, public domain                                                        |

## How it draws

- **Projected once.** [`@mapez/mapi-proj4`](../mapi-proj4) projects every point the first time that a CRS is asked for, and places the shapes on each image. The plugin has no formulas of its own. The points of the two CRSs that were used last are kept, at 8 bytes for each point.
- **Only what is in the image.** The box of each polygon is compared with that of the image, with room for the outline. That is also what makes a polygon across the 180° line show up on both sides.
- **In full detail.** Nothing is simplified, to test the worst case.
- **One image after another**, in slices of 8 ms, so that an image nobody waits for any more is dropped.
