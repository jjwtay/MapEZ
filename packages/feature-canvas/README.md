# @mapez/feature-canvas

Draws points, lines and areas on a canvas, and says which of them is under the pointer. It knows no map library: a [`Mapi`](https://jjwtay.github.io/MapEZ/packages/mapi) tells it where a place is, so it works with Leaflet, CesiumJS and any other, also in a web worker.

[`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc) and [`@mapez/cesium-wc`](https://jjwtay.github.io/MapEZ/packages/cesium-wc) have an element for the feature layers of ArcGIS on top of it.

## Install

```sh
npm install @mapez/feature-canvas @mapez/client-core
```

## Draw

Features are like those of GeoJSON, with a `geometry` in degrees. `styleOf` says how each one looks, and the last one is on top:

```ts
import type { ShapeFeature } from "@mapez/client-core";
import { FeatureCanvas } from "@mapez/feature-canvas";
import { LeafletMapi } from "@mapez/mapi-leaflet";

const roads: readonly ShapeFeature[] = [
  {
    layer: "roads",
    id: 1,
    properties: { lanes: 4 },
    geometry: {
      type: "LineString",
      coordinates: [
        [4.9, 52.37],
        [5.1, 52.09],
      ],
    },
    source: undefined,
  },
];

const features = new FeatureCanvas();

function draw(): void {
  const { width, height } = canvas;
  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, width, height);
  features.draw(context, roads, {
    mapi: new LeafletMapi(map),
    area: [0, 0, width, height], // left, top, right, bottom
    styleOf: ({ properties }) => ({
      stroke: Number(properties.lanes) > 2 ? "red" : "gray",
      width: 3,
    }),
  });
}
```

The canvas is yours: you clear it, and draw again when the map has moved. For screens with more pixels, make it larger and scale its context. One unit has to be one pixel of the `mapi`.

## Styles

A `FeatureStyle` has colors as CSS has them, and lengths in pixels. Nothing in it is required, and what has neither `fill` nor `stroke` is not drawn. `styleOf` can give `undefined` for that too.

| Option                    | For           | Default        |                                                         |
| ------------------------- | ------------- | -------------- | ------------------------------------------------------- |
| `fill`                    | points, areas |                | The color inside                                        |
| `stroke`, `width`, `dash` | all           | `width: 1`     | The line, or the outline                                |
| `opacity`                 | all           | `1`            | How opaque all of it is                                 |
| `shape`, `size`           | points        | `circle`, `10` | `circle`, `square`, `diamond`, `triangle`, `cross`, `x` |
| `picture`                 | points        |                | The address of an image, in place of the shape          |
| `angle`, `offset`         | points        |                | Turned to the right, in degrees, and moved              |

A picture is loaded once. The `onChange` of `new FeatureCanvas({ onChange: draw })` tells when it is there. If it cannot be loaded, the shape is drawn. The server has to allow other origins to read it.

## What is under the pointer

```ts
canvas.addEventListener("click", ({ offsetX: x, offsetY: y }) => {
  const [topmost] = features.featuresAt({ x, y });
  console.log(topmost?.properties);
});
```

`featuresAt` gives the features of the last drawing, the topmost first. It compares shapes and not colors, so it also works for areas that are almost transparent. Its second parameter is how many pixels a point or a line can be away, `3` by default. An area without a `fill` has only its edge.

## Load and draw

A `SourceCanvas` also loads the features that the map shows. Its source is a `FeatureSource` of [`@mapez/client-core`](https://jjwtay.github.io/MapEZ/packages/client-core), such as [`ArcGISFeatures`](https://jjwtay.github.io/MapEZ/packages/arcgis-client):

```ts
import { SourceCanvas } from "@mapez/feature-canvas";

const roads = new SourceCanvas({ onChange: draw });
roads.show({ source, styleOf: () => ({ stroke: "gray", width: 3 }) });

function draw(): void {
  const view = { box: [4, 51, 6, 53], resolution: 0.005 } as const; // degrees, and those of a pixel
  void roads.load(view);
  context.clearRect(0, 0, canvas.width, canvas.height);
  roads.draw(context, view, { mapi, area: [0, 0, canvas.width, canvas.height] });
}
```

Call `draw` also when the map has moved. `load` asks only for what is missing, and not again for the same `view`. After another `show`, the old features stay until the new ones are there. Errors go to `onError`, and `stop()` ends all requests.

## Only what is needed

- **Load what the map shows:** the `FeatureStore` of [`@mapez/client-core`](https://jjwtay.github.io/MapEZ/packages/client-core) does that for a source such as [`ArcGISFeatures`](https://jjwtay.github.io/MapEZ/packages/arcgis-client), and keeps what it has. What is outside of `area` is not drawn.
- **The world more than once:** with `turns: [-1, 0, 1]`, a flat map has the features again 360 degrees to the west and the east.
- **The far side of a globe:** a `Mapi` can give `NaN` for a place that cannot be seen. Points are left out there, and lines have a gap. `CesiumMapi` gives a pixel for these places too, so leave them out yourself, such as with the `EllipsoidalOccluder` of CesiumJS. An area that is only partly seen needs more: see below.
- **Across 180 degrees:** shapes are drawn as they are. [`@mapez/geometry`](https://jjwtay.github.io/MapEZ/packages/geometry) cuts those that go around the earth.

## A map with a horizon

A `Mapi` knows only places. It cannot say where a line ends at the horizon of a globe, or what is seen of an area whose corners are all behind it. For that, give a `LineProjector` as the `mapi`. It says where whole lines are:

```ts
import type { LineProjector } from "@mapez/feature-canvas";

const projector: LineProjector = {
  pointsOf: (points) => points.filter(isSeen).flatMap(pixelOf), // x, y, x, y, …
  linesOf: (line) => seenPartsOf(line).map((part) => part.flatMap(pixelOf)),
  areasOf: (ring) => ({
    rings: [alongTheHorizon(ring).flatMap(pixelOf)],
    edges: seenPartsOf(ring).map((part) => part.flatMap(pixelOf)), // where the stroke is
  }),
};
```

`<cesium-arcgis-feature-layer>` of [`@mapez/cesium-wc`](https://jjwtay.github.io/MapEZ/packages/cesium-wc) has one for CesiumJS.
