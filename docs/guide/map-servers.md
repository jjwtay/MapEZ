# Map servers in any map library

WMS, WMTS and ArcGIS servers can do more than give images: they say what is at a place, which zooms and layers they have, and who may see them. Four packages do this without any map library:

| Package                                           | Use it for                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| [`@mapez/wms-client`](/packages/wms-client)       | Clicks on the layers of a WMS                                      |
| [`@mapez/wmts-client`](/packages/wmts-client)     | The tiles of a WMTS, and clicks on them                            |
| [`@mapez/arcgis-client`](/packages/arcgis-client) | Map and image services of ArcGIS, with clicks and logins           |
| [`@mapez/client-core`](/packages/client-core)     | What they share: features, places in a reference system, and grids |

For Leaflet, there are ready-made elements on top of them: see [Leaflet web components](/guide/leaflet-web-components). The rest of this page is for other libraries, with CesiumJS as the example.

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
    ? undefined
    : Resource.fetchImage({ url, preferImageBitmap: true, flipY: true });
};
scene.imageryLayers.addImageryProvider(provider);
```

Images of an ArcGIS server that wants a login cannot be loaded by their address alone. `loadImage` of `@mapez/arcgis-client` sends the login along. WebGL has images upside down, so flip them:

```ts
const image = await loadImage(url, { bitmap: { imageOrientation: "flipY" } });
```

## Other reference systems

`pointIn` knows web mercator and degrees. For a national or polar grid, convert the place with [`@mapez/mapi-proj4`](/packages/mapi-proj4), and describe the tiles of your map with `mapGrid`. The clients themselves only pass the name of the system on.
