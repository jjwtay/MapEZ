# Map servers in any map library

WMS, WMTS and ArcGIS servers can do more than give images: they say what is at a place, which zooms and layers they have, and who may see them. Five packages do this without any map library:

| Package                                             | Use it for                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| [`@mapez/wms-client`](/packages/wms-client)         | The images of a WMS, and clicks on them                             |
| [`@mapez/wmts-client`](/packages/wmts-client)       | The tiles of a WMTS, and clicks on them                             |
| [`@mapez/arcgis-client`](/packages/arcgis-client)   | Services of ArcGIS, with clicks, features and logins                |
| [`@mapez/client-core`](/packages/client-core)       | What they share: features, places in a reference system, and grids  |
| [`@mapez/feature-canvas`](/packages/feature-canvas) | Drawing features on a canvas, and finding the one under the pointer |

There are ready-made elements on top of them: see [Leaflet web components](/guide/leaflet-web-components), and [CesiumJS web components](/guide/cesium-web-components). The rest of this page is for using the clients directly, with CesiumJS as the example.

## Say where a click is

A server wants a place in the units of a reference system, and the size of a pixel there. Both come from your map. In CesiumJS, this is a place on the globe:

```ts
import { type MapPoint, pointIn } from "@mapez/client-core";
import { BoundingSphere, Cartesian2, Cartographic, Math as CesiumMath, type Scene } from "cesium";

const crs = "EPSG:3857";

function placeAt(scene: Scene, x: number, y: number): MapPoint | undefined {
  const { camera, canvas, globe } = scene;
  const ray = camera.getPickRay(new Cartesian2(x, y));
  const position = ray && globe.pick(ray, scene);
  if (!position) {
    return undefined; // the sky
  }
  const { longitude, latitude } = Cartographic.fromCartesian(position);
  const lat = CesiumMath.toDegrees(latitude);
  const lng = CesiumMath.toDegrees(longitude);
  const sphere = new BoundingSphere(position, 0);
  const meters = camera.getPixelSize(sphere, canvas.clientWidth, canvas.clientHeight);
  // Web mercator is larger than the earth away from the equator.
  return { crs, point: pointIn(crs, { lat, lng }), resolution: meters / Math.cos(latitude) };
}
```

## Ask the servers

Each client then takes the place, and gives a list of features in the same form:

```ts
import { ArcGISMap, loadService } from "@mapez/arcgis-client";
import { imageAround } from "@mapez/client-core";
import { askWMS } from "@mapez/wms-client";

const roads = new ArcGISMap(await loadService("https://example.com/…/Roads/MapServer"));

async function featuresAt(place: MapPoint) {
  return [
    ...((await roads.featuresAt(place)) ?? []),
    ...(await askWMS("https://example.com/wms", imageAround(place), { layers: ["rivers"] })),
  ];
}
```

## Show tiles

`chooseTiles` finds the tiles of a WMTS that fit to the grid of your map, and `tilesFor` does the same for an ArcGIS service. The `WebMercatorTilingScheme` of CesiumJS has the grid `WEB_MERCATOR`:

```ts
import { WEB_MERCATOR } from "@mapez/client-core";
import { chooseTiles, loadCapabilities } from "@mapez/wmts-client";
import { Resource, UrlTemplateImageryProvider, WebMercatorTilingScheme } from "cesium";

const capabilities = await loadCapabilities("https://example.com/WMTSCapabilities.xml");
const tiles = chooseTiles(capabilities, WEB_MERCATOR, { layer: "roads" });
const [tileWidth, tileHeight] = tiles.tileSize;

const nothing = document.createElement("canvas");
nothing.width = nothing.height = 1;

const provider = new UrlTemplateImageryProvider({
  url: "", // each tile has its own, below
  tilingScheme: new WebMercatorTilingScheme(),
  minimumLevel: tiles.minZoom,
  maximumLevel: tiles.maxZoom,
  tileWidth,
  tileHeight,
});
provider.requestImage = (x, y, level) => {
  const url = tiles.urlOf({ x, y, z: level });
  return url === undefined
    ? Promise.resolve(nothing) // CesiumJS would ask again and again for undefined
    : Resource.fetchImage({ url, preferImageBitmap: true, flipY: true });
};
scene.imageryLayers.addImageryProvider(provider);
```

CesiumJS can show tiles in degrees too, with its `GeographicTilingScheme`. Give `chooseTiles` both grids, as `[DEGREES, WEB_MERCATOR]`, and `tiles.map` is the one that fits.

For a WMS, `wmsImageUrl` of `@mapez/wms-client` gives the address of an image for any box.

Images of an ArcGIS server that wants a login cannot be loaded by their address alone. `loadImage` of `@mapez/arcgis-client` sends the login along. CesiumJS wants images upside down, and colors that are not multiplied with their transparency yet. Otherwise half-transparent colors are too dark:

```ts
const bitmap = { imageOrientation: "flipY", premultiplyAlpha: "none" } as const;
const image = await loadImage(url, { bitmap });
```

## Draw features

Some servers give the features themselves, with their shapes. Load those that the map shows, and draw them on a canvas over it. For Leaflet and CesiumJS, [`<leaflet-arcgis-feature-layer>`](/packages/leaflet-wc#feature-layers-of-arcgis) and [`<cesium-arcgis-feature-layer>`](/packages/cesium-wc#feature-layers-of-arcgis) do that for you, also in a view to the horizon.

To do it yourself, such as for other features, here is the core of it over CesiumJS. It is for a camera that looks down, and areas that go beyond the horizon are not complete:

```ts
import { ArcGISFeatures, loadFeatureLayer } from "@mapez/arcgis-client";
import { FeatureStore, type FeatureView } from "@mapez/client-core";
import { FeatureCanvas } from "@mapez/feature-canvas";
import { CesiumMapi } from "@mapez/mapi-cesium";
import {
  Cartesian3,
  Ellipsoid,
  EllipsoidalOccluder,
  Math as CesiumMath,
  type Viewer,
} from "cesium";

async function addCounties(viewer: Viewer, context: CanvasRenderingContext2D) {
  const counties = new ArcGISFeatures(
    await loadFeatureLayer("https://example.com/…/FeatureServer/0"),
  );
  const store = new FeatureStore(counties, { onChange: draw });
  const canvas = new FeatureCanvas({ onChange: draw });
  const mapi = new CesiumMapi(viewer);

  function viewOf(): FeatureView {
    const { camera } = viewer;
    const { west, south, east, north } = camera.computeViewRectangle()!;
    const meters = camera.positionCartographic.height / context.canvas.height;
    return {
      box: [west, south, east, north].map(CesiumMath.toDegrees) as [number, number, number, number],
      resolution: meters / 111_320, // about how many degrees a pixel has
    };
  }

  function draw(): void {
    const { width, height } = context.canvas;
    const globe = new EllipsoidalOccluder(Ellipsoid.WGS84, viewer.camera.positionWC);
    context.clearRect(0, 0, width, height);
    canvas.draw(context, store.within(viewOf()), {
      area: [0, 0, width, height],
      styleOf: (feature) => counties.styleOf(feature),
      mapi: {
        // What is on the far side of the globe cannot be seen.
        latLngAltToContainerPoint: (place) =>
          globe.isPointVisible(Cartesian3.fromDegrees(place.lng, place.lat))
            ? mapi.latLngAltToContainerPoint(place)
            : { x: NaN, y: NaN },
      },
    });
  }

  viewer.camera.moveEnd.addEventListener(() => {
    draw();
    void store.load(viewOf());
  });
  await store.load(viewOf());
  return (x: number, y: number) => canvas.featuresAt({ x, y });
}
```

[`@mapez/cesium-overlay`](/packages/cesium-overlay) has such a canvas, which hides while the camera moves.

## Share clicks between layers

With several layers, a click should go to the topmost one that has something there. [`@mapez/interactions`](/packages/interactions) decides that, and waits for the servers of the layers. For CesiumJS, it is ready to use in [`@mapez/cesium-wc`](/packages/cesium-wc#layers-of-your-app), also without the elements:

```ts
import { interactionsOf } from "@mapez/cesium-wc/interactions";

interactionsOf(viewer).add({
  element: context.canvas,
  hitTest: ({ x, y }) => countiesAt(x, y)[0],
  on: { click: ({ hit }) => console.log(hit.properties) },
});
```

## Other reference systems

`pointIn` knows web mercator and degrees. For a national or polar grid, convert the place with [`@mapez/mapi-proj4`](/packages/mapi-proj4), and describe the tiles of your map with `mapGrid`. The clients themselves only pass the name of the system on.
