# @mapez/arcgis-client

Map services, image services and feature layers of ArcGIS: what they have, their tiles, images and features, what is at a place, and logins. It knows no map library, so it works with Leaflet, CesiumJS and any other.

[`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc) has elements for Leaflet that do all of this, and [`@mapez/cesium-wc`](https://jjwtay.github.io/MapEZ/packages/cesium-wc) has elements for map and image services in CesiumJS.

## Install

```sh
npm install @mapez/arcgis-client @mapez/client-core
```

## Show a service

Load what the service says about itself, and say what to show of it:

```ts
import { WEB_MERCATOR } from "@mapez/client-core";
import { ArcGISMap, loadImage, loadService } from "@mapez/arcgis-client";

const service = await loadService("https://example.com/arcgis/rest/services/Roads/MapServer");
const map = new ArcGISMap(service, { layers: ["Traffic", 5] });

const tiles = map.tilesFor(WEB_MERCATOR);
if (tiles) {
  // Ready-made tiles, by those of your map.
  const tile = tiles.tileOf({ x: 4, y: 2, z: 3 });
  const url = tile && map.tileUrl(tile);
} else {
  // An image of any part of your map.
  const box = [0, 0, 100000, 50000] as const; // west, south, east, north
  const url = map.imageUrl({ crs: "EPSG:3857", box, width: 800, height: 400 }, devicePixelRatio);
  const image = await loadImage(url);
}
```

`tilesFor` gives nothing when the service has no tiles, when they do not fit to the map, or when they do not have what the options ask for: the tiles always have all layers in them.

| Option           | For           | Default                |                                                          |
| ---------------- | ------------- | ---------------------- | -------------------------------------------------------- |
| `layers`         | `ArcGISMap`   | What the service shows | The layers to show, by id or name                        |
| `transparent`    | `ArcGISMap`   | `true`                 | Whether images are clear where there is nothing          |
| `rasterFunction` | `ArcGISImage` | That of the service    | How to make an image of the data: a name, or JSON        |
| `bands`          | `ArcGISImage` | Those of the service   | The bands for red, green and blue, by number or name     |
| `format`         | both          | `png32`, or `jpgpng`   | The format of images                                     |
| `params`         | both          |                        | Other parameters of images and questions, such as `time` |

CesiumJS wants images upside down, and colors that are not multiplied with their transparency yet. Load them with these options:

```ts
const bitmap = { imageOrientation: "flipY", premultiplyAlpha: "none" } as const;
const image = await loadImage(url, { bitmap });
```

`service.bounds` says where the data is, in degrees, if the service has it in degrees or in web mercator.

## Ask about a place

A place is a point in a reference system that has an EPSG code, with the size of a pixel of your map:

```ts
import { pointIn } from "@mapez/client-core";
import { ArcGISImage, loadService } from "@mapez/arcgis-client";

const crs = "EPSG:3857";
const place = { crs, point: pointIn(crs, { lat: 39, lng: -98 }), resolution: 100 };

// A map service has features.
for (const { layer, properties } of (await map.featuresAt(place, { tolerance: 5 })) ?? []) {
  console.log(layer, properties);
}

// An image service has a value for each pixel, such as a height.
const heights = new ArcGISImage(await loadService("https://example.com/…/ImageServer"));
const height = (await heights.valueAt(place))?.value;
```

Both give `undefined` at once when there is nothing to ask, such as for a service that cannot be asked. `queryLayers` of `featuresAt` are the layers that are `"visible"` at the scale of the map, only the `"top"` one that has something, or a list of your own.

## Load the features of a layer

A layer of a feature service, or of a map service, can give its points, lines or areas themselves. `ArcGISFeatures` loads them, and knows how the service draws them. The `FeatureStore` of [`@mapez/client-core`](https://jjwtay.github.io/MapEZ/packages/client-core) asks for what your map shows, and keeps it:

```ts
import { FeatureStore } from "@mapez/client-core";
import { ArcGISFeatures, loadFeatureLayer } from "@mapez/arcgis-client";

const layer = await loadFeatureLayer(
  "https://example.com/arcgis/rest/services/Roads/FeatureServer/0",
);
const features = new ArcGISFeatures(layer, { where: "lanes > 2", fields: ["name"] });
const store = new FeatureStore(features);

const view = { box: [4, 51, 6, 53], resolution: 0.005 } as const; // degrees, and those of a pixel
await store.load(view);
for (const feature of store.within(view)) {
  console.log(feature.properties, feature.geometry, features.styleOf(feature));
}
```

- **`styleOf`** gives a `FeatureStyle`: the colors, lines, markers and pictures of the service, also those that depend on a value. [`@mapez/feature-canvas`](https://jjwtay.github.io/MapEZ/packages/feature-canvas) draws them. What it does not know, such as a heat map or a rule in Arcade, has a plain style. Labels are left out.
- **All pages are loaded.** A service gives only so many features at once, often 1,000 or 2,000.
- **Lines and areas are simplified** to what can be seen at the `resolution`.
- **`isShownAt(scale)`** says whether the service shows the layer at the scale of your map.
- **`params`** has other parameters, such as `time`.

## Logins

When a server wants a login, the promises are rejected with a `RefusedError`. Its `reason` is `missing`, `ended` or `denied`. Ask the user then, and log in. The next requests to this server have the login:

```ts
import { loadService, logIn, RefusedError, serverOf } from "@mapez/arcgis-client";

try {
  await loadService(url);
} catch (error) {
  if (error instanceof RefusedError) {
    const { username, password } = await showLoginForm(error.reason);
    await logIn(serverOf(url), { username, password }); // rejected when they are wrong
    await loadService(url);
  }
}
```

- **`logIn`** takes a username and a password, a `token`, a function that gives one, such as of OAuth, or `{ credentials: "include" }` for what the browser has.
- **`logOut(server)`** ends it.
- **`watchLogin(url, listener)`** tells when the login for an address has changed, to load a layer again.
- **`hasLogin(url)`** says whether there is one. An `<img>` cannot send it, so load a tile with `loadFile` then.

Logins are only in the memory of the page. A password is exchanged for a token if the server has those, and then forgotten. A server without tokens gets it with each request, so use `https`. No login is ever in a message of an error.
