# @mapez/cesium-wc

Web components for [CesiumJS](https://cesium.com/platform/cesiumjs/): a globe and its layers in HTML. Options are attributes and properties, and changing one updates the globe.

```html
<cesium-map position="46.8, 8.2" height="400000" style="height: 400px">
  <cesium-tile-layer
    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    max-zoom="19"
    attribution="&copy; OpenStreetMap contributors"
  ></cesium-tile-layer>
</cesium-map>
```

It works as [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc) does for Leaflet. It has the globe, layers of tiles, WMS, WMTS, and map, image and feature services of ArcGIS, and markers and popups, with clicks on all of it.

## Install

```sh
npm install @mapez/cesium-wc cesium
```

`cesium` (1.121 or later) is a peer dependency. Register the elements, and load the stylesheet of CesiumJS:

```ts
import "cesium/Build/Cesium/Widgets/widgets.css";
import "@mapez/cesium-wc/define"; // registers the elements

// or, to choose when:
import { defineCesiumElements } from "@mapez/cesium-wc";
defineCesiumElements();
```

CesiumJS also loads files while it runs, such as its workers. Copy the folders `Assets`, `ThirdParty`, `Widgets` and `Workers` of `node_modules/cesium/Build/Cesium` to your site, and say where they are before your code runs:

```html
<script>
  window.CESIUM_BASE_URL = "/cesium/";
</script>
```

## The map

`<cesium-map>` fills itself with a globe, so give it a size. The globe is a `CesiumWidget`: CesiumJS without the buttons and panels of its `Viewer`. It has no imagery until you add a layer, and needs no account.

| Attribute  | What it says                                                         | Default                |
| ---------- | -------------------------------------------------------------------- | ---------------------- |
| `position` | The place of the camera, as `"lat, lng"` in degrees                  | Where CesiumJS puts it |
| `height`   | How high the camera is, in meters above the ellipsoid                | Where CesiumJS puts it |
| `heading`  | Where the camera looks, in degrees to the right from the north       | `0`                    |
| `pitch`    | How far up the camera looks: `0` is the horizon, `-90` straight down | `-90`                  |
| `roll`     | How far the camera is turned around the direction that it looks in   | `0`                    |

The position is that of the camera, not of the middle of the map. The two are the same when the camera looks straight down. When it is tilted, it looks at a place further away:

```html
<!-- From the south, towards the mountains -->
<cesium-map position="46.4, 8" height="6000" pitch="-15" style="height: 400px"></cesium-map>
```

Setting an attribute or property moves the camera at once, and ends a flight. Reading a property gives what the camera sees now, also after someone has turned the globe:

```ts
const map = document.querySelector("cesium-map");
map.heading = 90;
console.log(map.position, map.height);
```

For a flight, use the camera of CesiumJS: `map.cesium.camera.flyTo({ … })`.

### A viewer of your own

If your app already has a `Viewer` or a `CesiumWidget`, set it as `viewer`. The elements then add their layers to it, and no globe is made:

```ts
import { Viewer } from "cesium";
import { MapElement, TileLayerElement } from "@mapez/cesium-wc";
import "@mapez/cesium-wc/define";

const map = new MapElement();
map.viewer = new Viewer("globe", { baseLayer: false, baseLayerPicker: false });

const tiles = new TileLayerElement();
tiles.url = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
tiles.attribution = "&copy; OpenStreetMap contributors";
map.append(tiles);
document.body.append(map);
```

The viewer stays where it is on the page, and keeps its view unless the element has one of the attributes above. Removing the element removes its layers, and never destroys the viewer.

For other options of `CesiumWidget`, extend `MapElement` and override `createWidget(container)`.

## Layers

Layers go directly into the map. The order on the page is the order on the globe, with the last one on top. Moving an element moves its layer. Layers that your app adds with CesiumJS keep their place.

`<cesium-tile-layer>` shows tiles by their address. Only `url` is needed:

| Attribute     | What it says                                                                                            | Default   |
| ------------- | ------------------------------------------------------------------------------------------------------- | --------- |
| `url`         | The address, with `{z}`, `{x}` and `{y}`. Addresses for Leaflet work, also with `{s}`, `{r}` and `{-y}` |           |
| `subdomains`  | What `{s}` can be: a string of letters, or a JSON array                                                 | `abc`     |
| `tms`         | Whether `{y}` counts from the south                                                                     | `false`   |
| `tile-size`   | How many pixels wide and high a tile is                                                                 | `256`     |
| `min-zoom`    | The first zoom that the server has                                                                      | `0`       |
| `max-zoom`    | The last zoom that the server has                                                                       | No limit  |
| `bounds`      | The part of the world that has tiles, as `"south, west, north, east"`                                   | All of it |
| `attribution` | Where the tiles are from, as HTML. It is shown on the map                                               |           |
| `opacity`     | How much of the layer is seen, from `0` to `1`                                                          | `1`       |

- **Changing `opacity` keeps the layer.** Other changes replace it at the same place.
- **`max-zoom` is worth setting.** Nearer to the ground, CesiumJS then shows the last tiles larger. Without it, CesiumJS asks for tiles that the server does not have.
- **With `min-zoom`, the layer is not shown from far away,** where the globe would need earlier tiles.
- **With `bounds`, nothing is asked outside them.** CesiumJS would also stretch the edges of the lowest layer over the rest of the globe, which the element prevents.
- **The server has to allow other origins** (CORS), because the tiles are drawn with WebGL. Leaflet does not need that.

## WMS layers

`<cesium-wms-tile-layer>` shows the images of a Web Map Service. It needs the address of the server, and the names of its `layers`:

```html
<cesium-wms-tile-layer
  url="https://wms.geo.admin.ch/"
  layers="ch.bafu.schutzgebiete-paerke_nationaler_bedeutung"
  transparent
  bounds="45.7, 5.8, 47.9, 10.6"
  attribution="&copy; swisstopo"
></cesium-wms-tile-layer>
```

| Attribute     | What it says                                                                                 | Default                                    |
| ------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `url`         | The address of the server. It can have a `{s}` for one of the `subdomains`                   |                                            |
| `layers`      | The names of the layers, separated by commas                                                 |                                            |
| `styles`      | The names of their styles, in the same order. The last ones can be missing                   | Those of the server                        |
| `format`      | The format of the images                                                                     | `image/jpeg`, `image/png` if `transparent` |
| `transparent` | Whether the layers below are seen where this one has nothing                                 | `false`                                    |
| `version`     | The version of WMS: `1.0.0`, `1.1.0`, `1.1.1` or `1.3.0`                                     | `1.1.1`                                    |
| `crs`         | The reference system of the images: `EPSG:4326`, `CRS:84` or `EPSG:3857`                     | `EPSG:4326`                                |
| `params`      | Other parameters of all requests, such as a time, as a JSON object: `{"TIME": "2026-01-01"}` |                                            |

`tile-size`, `min-zoom`, `max-zoom`, `bounds`, `attribution` and `opacity` work as for [other layers](#layers).

- **Images in degrees go to the poles,** and those in web mercator do not. CesiumJS turns the latter into degrees itself. Take `EPSG:3857` if the server is faster with it, or has nothing else.
- **The attributes for the server are those of `<leaflet-wms-tile-layer>`,** except `service`, `request` and `uppercase`, which are not needed here. There is no `drawn-within` either.

## WMTS layers

`<cesium-wmts-tile-layer>` shows a layer of a Web Map Tile Service. It is registered on its own, since what reads the description of a server would make each app larger:

```js
import "@mapez/cesium-wc/define";
import "@mapez/cesium-wc/define-wmts"; // or defineWMTSElement() of "@mapez/cesium-wc/wmts"
```

Say where the server is, and which layer. The element reads the rest from the description that each WMTS has of itself: the addresses of the tiles, their zooms, the format and the area:

```html
<cesium-wmts-tile-layer
  url="https://wmts.geo.admin.ch/EPSG/3857/1.0.0/WMTSCapabilities.xml"
  layer="ch.swisstopo.pixelkarte-farbe"
  attribution="&copy; swisstopo"
></cesium-wmts-tile-layer>
```

| Attribute     | What it says                                                                                      | Default                                  |
| ------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `url`         | The address of the server, or that of its description, which often ends in `WMTSCapabilities.xml` |                                          |
| `layer`       | The name of the layer, which is its `ows:Identifier` in the description                           |                                          |
| `layer-style` | The name of the style                                                                             | That of the server                       |
| `format`      | The format, such as `image/png`                                                                   | The first one of images                  |
| `dimensions`  | Values such as a time, as a JSON object: `{"Time": "2026-01-01"}`                                 | Those of the server                      |
| `matrix-set`  | The name of the grid of the tiles                                                                 | The one that fits and has the most zooms |
| `params`      | Other parameters of all requests, such as a key, as a JSON object                                 |                                          |

`min-zoom`, `max-zoom`, `bounds`, `attribution` and `opacity` work as for [other layers](#layers). `tile-size`, `subdomains` and `tms` do nothing, since the description has all of that.

- **The tiles have to be in web mercator or in degrees,** with the usual zooms, since CesiumJS has no others. For a layer that has only other ones, the error says which.
- **The server has to allow other origins to read its description.** If it does not, put a copy on your own server, and take its address as `url`. The tiles themselves need the permission too, as for all layers.
- **The description is loaded once** for all layers of a server that are on the page. Until it is there, `element.cesium` is a layer that is not `ready`.
- **Errors,** such as a layer that the server does not have, are in the console. To have them yourself, listen to `errorEvent` of the `ImageryLayer`, as in `layer.cesium.errorEvent.addEventListener((error) => …)`.

## ArcGIS layers

`<cesium-arcgis-map-layer>` shows a map service of ArcGIS Server or ArcGIS Online, whose address ends in `/MapServer`. `<cesium-arcgis-image-layer>` shows an image service, such as for heights or satellite images, whose address ends in `/ImageServer`:

```html
<cesium-arcgis-image-layer
  url="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
  raster-function="Hillshade Elevation Tinted"
></cesium-arcgis-image-layer>
<cesium-arcgis-map-layer
  url="https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer"
  layers="WatchesWarnings"
  opacity="0.7"
></cesium-arcgis-map-layer>
```

The element first asks the service what it has, and then shows it in the way that suits it:

- **Ready-made tiles,** if the service has some in web mercator or in degrees. Nearer than their last zoom, they are shown larger.
- **Images** otherwise, one for each tile of the globe. Tiles have all layers in them, so with `layers`, `raster-function`, `bands` or `params` there are always images.

| Attribute         | For         | What it says                                                                                           | Default                                                  |
| ----------------- | ----------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| `url`             | both        | The address of the service                                                                             |                                                          |
| `layers`          | map layer   | The layers of the service to show, by id or name, separated by commas. A group shows all that is in it | What the service shows                                   |
| `transparent`     | map layer   | Whether images let through what is below                                                               | `true`                                                   |
| `raster-function` | image layer | How the server makes an image of the data: the name of a function, or a rule with arguments as JSON    | That of the service                                      |
| `bands`           | image layer | The bands that are red, green and blue in the image, by name or by number from 0, such as `3,2,1`      | Those of the service                                     |
| `format`          | both        | The format of images                                                                                   | `png32` for a map layer, and `jpgpng` for an image layer |
| `params`          | both        | Other parameters for images and clicks, as a JSON object, such as `{"time": "1735689600000"}`          |                                                          |
| `crs`             | both        | The reference system of images: `EPSG:4326` or `EPSG:3857`. Only those in degrees go to the poles      | `EPSG:4326`                                              |
| `tile-size`       | both        | How many pixels wide and high an image is                                                              | `256`                                                    |
| `min-zoom`        | both        | The first zoom that is shown                                                                           | `0`                                                      |
| `max-zoom`        | both        | The last zoom that is asked for. Nearer to the ground, its images are shown larger                     | The last one of ready-made tiles, and else no limit      |
| `bounds`          | both        | The part of the world that the layer is shown in, as `"south, west, north, east"`                      | What the service says for ready-made tiles, and else all |
| `attribution`     | both        | Where the data is from, as HTML                                                                        | What the service says                                    |
| `opacity`         | both        | How much of the layer is seen, from `0` to `1`                                                         | `1`                                                      |

- **Labels can be cut off or there twice** where two images meet, since the server draws each one alone. With `tile-size="512"` there are fewer such places, and fewer requests.
- **`bounds` are worth setting** for a service of a small area without ready-made tiles. The globe else asks for images of the rest of the world too.
- **The server has to allow requests from other origins,** as ArcGIS does by default.
- **Errors** are in the console, such as of a service that is not there. To have them yourself, listen to `errorEvent` of the `ImageryLayer`, as in `layer.cesium.errorEvent.addEventListener((error) => …)`. Those of an image go to the `errorEvent` of `layer.cesium.imageryProvider`.
- **The attributes for the service are those of [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc#map-services-of-arcgis).** `z-index` and `drawn-within` are not among them.

### Feature layers of ArcGIS

`<cesium-arcgis-feature-layer>` loads the points, lines or areas of a layer, and draws them in the browser, on a canvas over the globe. Its address ends in the number of the layer, in a feature service or a map service:

```html
<cesium-arcgis-feature-layer
  url="https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Counties_Generalized_Boundaries/FeatureServer/0"
  where="POPULATION > 100000"
  fields="NAME, POPULATION"
></cesium-arcgis-feature-layer>
```

Take it rather than the map layer when you want to choose how things look, or to react to the pointer at once. Take the map layer for very many features, for labels, or for something that should lie below entities.

| Attribute              | What it says                                                                                                                                                                | Default                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `url`                  | The address of the layer, with its number                                                                                                                                   |                                |
| `where`                | Which features to show, as a condition of SQL                                                                                                                               | All of them                    |
| `fields`               | The fields that features have as `properties`, separated by commas. Fewer load faster                                                                                       | All of them                    |
| `params`               | Other parameters for the service, as a JSON object, such as `{"time": "1735689600000"}`                                                                                     |                                |
| `max-features`         | How many features to load at most for a part of the map, which is 256 to 512 pixels wide on most maps. With more, some are missing, and the layer has an error that says so | `5000`                         |
| `tolerance`            | How close the pointer has to be to a point or a line, in pixels                                                                                                             | `3`                            |
| `min-zoom`, `max-zoom` | The zooms that features are shown at, as on a flat map. In a view to the horizon, near places have a higher zoom than far ones                                              | What the service says          |
| `continuous`           | Whether to draw in each frame while the camera moves. With `false`, the layer is hidden until the camera is still                                                           | It draws as long as it is fast |
| `attribution`          | Where the data is from, as HTML                                                                                                                                             | What the service says          |
| `opacity`              | How much of the layer is seen, from `0` to `1`                                                                                                                              | `1`                            |

- **The canvas is above all that CesiumJS draws.** Mountains, buildings and entities do not hide the features, and no imagery covers them. What is beyond the horizon is not drawn, and has no clicks.
- **With terrain, the corners of shapes are on the ground.** An edge between them is straight, so a long one can go through a hill or above a valley.
- **It loads what the camera sees once that is still,** one part after the other, and keeps it. Shapes come with the details that can be seen. In a view to the horizon, far places have large parts with few details, so there are never more than 64 parts.
- **Edges are straight in degrees,** as on a flat map: one between two places on the same latitude stays on it. CesiumJS itself takes the shortest way by default.
- **Several of these layers** have the order of the page, with the last one on top.
- **All modes of the scene work,** also the flat map and the Columbus view.

The layer looks as the service says: a symbol for all, for each value or for each range. Labels are not shown. To choose yourself, set `styleOf`. It gets each feature along with the style of the service, and gives a style, or `undefined` to leave the feature out:

```js
const counties = document.querySelector("cesium-arcgis-feature-layer");

counties.styleOf = ({ properties }, style) => ({
  ...style,
  fill: properties.POPULATION > 1_000_000 ? "#d7301f" : "#fdcc8a",
});
```

It is called for each feature in each drawing, so keep it short. Set it again when something else has changed that it depends on. [`@mapez/feature-canvas`](https://jjwtay.github.io/MapEZ/packages/feature-canvas#styles) lists all that a style can have.

`refresh()` loads all again, such as after a change on the server. Errors go to the `errorEvent` of `layer.cesium` if that has a listener, and else to the console.

### Logins for ArcGIS servers

Some services are only for users who log in. Their layers show nothing until then, let clicks through, and leave the rest of the globe alone. Each of them dispatches the event `cesium-login-needed`, which bubbles, so one listener on the map is enough:

```js
import { logIn, logOut } from "@mapez/cesium-wc";

const map = document.querySelector("cesium-map");

map.addEventListener("cesium-login-needed", async (event) => {
  event.preventDefault(); // we take care of it, so it is no error
  const { server, reason } = event.detail; // "missing", "ended" or "denied"
  const { username, password } = await showLoginForm(reason);
  await logIn(server, { username, password }); // rejected when they are wrong
});
```

`logIn` is for a server, and not for one layer: all layers on it load again, and those that you add later have the login from the start. `logOut(server)` ends it, and what the layers show goes away. `layer.loginNeeded` has the same as the event, for later.

**One login counts for the whole page.** With a Leaflet map of `@mapez/leaflet-wc` next to the globe, log in once, with the `logIn` of either package. Each map has its own event, so listen to both.

The page of `@mapez/leaflet-wc` tells about [the other ways to log in, such as with a token, and what happens with a password](https://jjwtay.github.io/MapEZ/packages/leaflet-wc#logins-for-arcgis-servers).

## Markers

`<cesium-marker>` puts an image at a place. Without an `image`, it is a pin:

```html
<cesium-marker latlng="46.948, 7.447"></cesium-marker>
<cesium-marker latlng="47.377, 8.541" color="crimson"></cesium-marker>
<cesium-marker
  latlng="46.204, 6.143"
  image="/boat.svg"
  image-size="32, 32"
  image-anchor="16, 16"
></cesium-marker>
```

| Attribute      | What it says                                                                                | Default                          |
| -------------- | ------------------------------------------------------------------------------------------- | -------------------------------- |
| `latlng`       | The place, as `"lat, lng"` in degrees, or with a height: `"lat, lng, height"`               |                                  |
| `color`        | The color of the pin, as in CSS                                                             | `royalblue`                      |
| `image`        | The address of an image in place of the pin. The property also takes `<img>` and `<canvas>` |                                  |
| `image-size`   | How wide and high the image is shown, as `"x, y"` in pixels                                 | Its own size; `48, 48` for a pin |
| `image-anchor` | The pixel of the image that is at the place, as `"x, y"` from the top left                  | The middle of its bottom edge    |
| `opacity`      | How much of the marker is seen, from `0` to `1`                                             | `1`                              |

- **It stands on the ground,** also on mountains. With a height in meters above the ellipsoid, it is there. The properties are `latLng`, `imageSize` and `imageAnchor`, as arrays.
- **It has [all events of a layer](#clicks-on-layers)** without a `hitTest`, and comes before all imagery. Where markers overlap, the one that is drawn on top gets the event.
- **Changes keep the marker,** so you can move it in every frame.
- **The server of an image has to allow other origins** (CORS), as with tiles.
- **`marker.cesium` is its `Billboard`,** for what has no attribute, such as `scaleByDistance`. All markers of a globe are in one `BillboardCollection`, so there can be thousands.
- **In 2D and Columbus view, markers on the ground need CesiumJS 1.146 or later.** Earlier versions do not draw any billboards there that stand on the ground. With a height, such as `"46.948, 7.447, 0"`, they do.

## Popups

Put a `<cesium-popup>` in a marker, and a click on that opens it. Its children are its content:

```html
<cesium-marker latlng="46.948, 7.447">
  <cesium-popup><b>Bern</b> is the capital of Switzerland.</cesium-popup>
</cesium-marker>

<cesium-popup latlng="47.377, 8.541" open>A popup without a marker.</cesium-popup>
```

| Attribute             | What it says                                                          | Default                                          |
| --------------------- | --------------------------------------------------------------------- | ------------------------------------------------ |
| `open`                | Whether it is open                                                    | `false`                                          |
| `latlng`              | Its place, as for a marker                                            | Above the marker, or where the layer was clicked |
| `offset`              | How far it is from there, as `"x, y"` in pixels to the right and down | `0, 0`                                           |
| `max-width`           | In pixels                                                             | `300`                                            |
| `max-height`          | In pixels. Higher content can be scrolled                             | No limit                                         |
| `auto-close`          | Whether it closes when another one opens                              | `true`                                           |
| `close-on-click`      | Whether a click on the map closes it                                  | `true`                                           |
| `close-on-escape-key` | Whether the Escape key closes it                                      | `true`                                           |
| `close-button`        | Whether it has a button that closes it                                | `true`                                           |
| `close-button-label`  | What screen readers say for that button                               | `Close popup`                                    |

- **`open` works as in `<details open>`.** Set it to open the popup, and remove it to close it. When someone else opens or closes it, the element sets or removes it.
- **The events are `popupopen` and `popupclose`.** They bubble to the marker and the map, and `event.target` is the popup.
- **It follows its place** while the camera moves, and is hidden while that is beyond the horizon. Where there is no room above its place, it goes below.
- **Its content is on the page,** not in the picture of CesiumJS: links, forms and React work in it. The elements of the content move over the globe while the popup is in a map. To replace them, use `replaceChildren()`, `textContent` or `innerHTML` of the element.

### Popups for layers

A popup works in any layer element with a `hitTest` or with questions to a server. It opens where the layer was clicked. `contentOf` makes its content from the `hit`:

```html
<cesium-wms-tile-layer
  url="https://wms.geo.admin.ch/"
  layers="ch.bafu.schutzgebiete-paerke_nationaler_bedeutung"
>
  <cesium-popup></cesium-popup>
</cesium-wms-tile-layer>
```

```js
const popup = document.querySelector("cesium-wms-tile-layer > cesium-popup");

popup.contentOf = ([feature]) => feature.properties.name;
```

- **A string is shown as text,** so what a server sends cannot add HTML to your page. For more than text, give a node, such as an element that you have made.
- **With `null`, `undefined` or an empty text, it does not open.**

### How popups look

Popups have the class `cesium-wc-popup`, and the parts `content`, `tip` and `close-button`:

```css
.cesium-wc-popup::part(content) {
  color: white;
  background: #222;
}
.cesium-wc-popup::part(tip) {
  background: #222;
}
```

## Clicks and other pointer events

Listen to the map as to any element. Its events say where on the globe they are:

```js
const map = document.querySelector("cesium-map");

map.addEventListener("click", ({ latlng }) => {
  if (latlng) {
    console.log(latlng.lat, latlng.lng, latlng.alt);
  }
});
```

| Of the event     | What it says                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| `latlng`         | The place on the ground: `lat` and `lng` in degrees, and the height `alt` in meters above the ellipsoid |
| `cartesian`      | The same place as a `Cartesian3` of CesiumJS                                                            |
| `containerPoint` | The pixel on the canvas of CesiumJS, as a `Cartesian2`                                                  |

These are `click`, `dblclick`, `contextmenu`, `pointerdown`, `pointerup`, `pointerover`, `pointermove` and `pointerout`.

- **In the sky there is no place.** `latlng` and `cartesian` are `undefined` there.
- **Turning the globe is no `click`,** and zooming with the right button is no `contextmenu`. On macOS and Linux, browsers send `contextmenu` as soon as the button goes down, so there it comes before such a zoom.
- **With a [viewer of your own](#a-viewer-of-your-own),** the element has the events of the viewer too, wherever that is on the page.

### Clicks on layers

Say what a layer has at a place, and it gets the clicks there. `hitTest` gets the pixel, and where that is:

```js
const layer = document.querySelector("cesium-tile-layer");

layer.hitTest = (point, { latlng }) => stations.find((one) => isNear(one, latlng));
layer.addEventListener("click", ({ hit, latlng }) => console.log(hit.name, latlng));
```

What `hitTest` gives is the `hit` of the event. `undefined`, `null` and `false` are no hit.

- **The topmost layer with a hit gets the event.** The layers below never hear of it, and neither does the map. `event.passOn()` lets it go on, and with the attribute `bubbling-pointer-events`, all events of the layer go on.
- **A layer is asked only for events that it has a listener for,** and only where it can be seen: not in the sky, and not outside its `bounds`.
- **`hitTest` can ask a server.** For `click` and `contextmenu` it can give a promise. Layers below wait for it for 500 ms (`yield-after`), and after 1000 ms (`give-up-after`) there is no hit. The map gets the click if nobody wants it and the globe has not moved.
- **The globe can be turned from a hit,** unless the layer listens to `pointerdown`. It then has all moves until the button is up, such as to drag something.

### Clicks on WMS and WMTS layers

These layers need no `hitTest`. Listen to the element, and it asks the server what is there, with GetFeatureInfo:

```js
const layer = document.querySelector("cesium-wms-tile-layer");

layer.addEventListener("click", ({ hit }) => {
  for (const { layer: name, properties } of hit) {
    console.log(name, properties);
  }
});
```

The `hit` is a list of features. When there are none, the click goes on to the layers below. Each feature has the same form for every server, and as in [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc#clicks-on-wms-layers):

| Property     | What it is                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| `layer`      | The layer that it is of, as far as the answer says                                                                    |
| `id`         | Its id, if it has one                                                                                                 |
| `properties` | What the server says about it, by name                                                                                |
| `source`     | The feature as the server gave it. Its geometry is there, often in the reference system of the images, not in degrees |

| Attribute       | What it says                                                                                       | Default                                                |
| --------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `info-format`   | The format. Without a `readInfo`, it has to be GeoJSON                                             | `application/json`, and for a WMTS what the server has |
| `query-layers`  | The layers to ask, separated by commas. Only for a WMS                                             | All of `layers`                                        |
| `feature-count` | How many features to give at most. Only for a WMS                                                  | `10`                                                   |
| `wms-url`       | The address of a WMS with the same layer, for a WMTS that only has images. It answers in its place |                                                        |

- **The question is about the image that the globe shows there,** so `params`, such as a time, go with it. CesiumJS does not say which image that is. The element finds it in the same way as CesiumJS. On a tilted globe, it is now and then the one of the next zoom, which shows the same place too.
- **Only `click` and `contextmenu` ask,** and only when the element has a listener for it. A `Viewer` does not ask on its own when an entity is selected.
- **The server has to allow requests from other origins.** A request that fails is no hit, and the error is in the console, or goes to `onError` of [`interactionsOf`](#layers-of-your-app).
- **Cookies** go only to the servers that are `TrustedServers` of CesiumJS, as for the images.
- **A slow server** needs a higher `give-up-after` than the default of 1000 milliseconds.

For GML, and the XML of ArcGIS Server, there is `readGml`, in a module of its own. For any other format, `readInfo` is a function of yours:

```js
import { readGml } from "@mapez/cesium-wc/gml";

layer.infoFormat = "application/vnd.ogc.gml"; // one that the server has
layer.readInfo = readGml;
```

`featuresAt(latlng)` asks without a click. With it, a `hitTest` of your own can leave features out:

```js
layer.hitTest = async (point, { type, latlng, signal }) => {
  if (type !== "click" || !latlng) return false; // no request each time the pointer moves
  const features = await layer.featuresAt(latlng, { signal });
  const rain = features.filter(({ properties }) => properties.GRAY_INDEX > 0);
  return rain.length > 0 && rain;
};
```

### Clicks on ArcGIS layers

These layers ask their service too. A map service has a list of features, the topmost first, in the same form as [those of a WMS](#clicks-on-wms-and-wmts-layers). An image service has the value of the pixel:

```js
const roads = document.querySelector("cesium-arcgis-map-layer");
const heights = document.querySelector("cesium-arcgis-image-layer");

roads.addEventListener("click", ({ hit }) => console.log(hit[0].layer, hit[0].properties));
heights.addEventListener("click", ({ hit }) => console.log(`${hit.value} m`));
```

| Attribute               | For         | What it says                                                                                                                                           | Default   |
| ----------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| `query-layers`          | map layer   | Which layers to ask: those that are shown, the `top` one of them that has something there, or a list of ids or names, which are asked also when hidden | `visible` |
| `tolerance`             | map layer   | How close a click has to be to a feature, in pixels of the image                                                                                       | `3`       |
| `query-raster-function` | image layer | The function for the value, such as a slope. Without it, the value is that of the data, whatever the image shows                                       |           |

- **Where there is nothing,** the click goes on to the layers below. So does one on a layer that is not shown from so far away, or whose service cannot be asked.
- **The `hit` of an image service** has the `value` of the first band, the `values` of all bands, and the answer of the server as `source`. From afar, a pixel covers a large area, and the server gives one value for it.
- **Without a click,** `await roads.featuresAt(latlng)` and `await heights.valueAt(latlng)` give the same, also in a [`hitTest` of your own](#clicks-on-wms-and-wmts-layers).

### Clicks on feature layers

A [feature layer of ArcGIS](#feature-layers-of-arcgis) knows what is under the pointer without a question to the server. So it has all events at once, also `pointermove` and `dblclick`:

```js
counties.addEventListener("click", ({ hit }) => {
  const [topmost] = hit;
  console.log(topmost.properties.NAME, topmost.geometry);
});
counties.addEventListener("pointermove", ({ hit }) => showName(hit[0].properties.NAME));
counties.addEventListener("pointerout", () => hideName());
```

The `hit` is a list of features, the topmost first, with a `geometry` in degrees like that of GeoJSON. Where there is none, the event goes on to the layers below. The pointer is a hand over features when the element has a listener for `click`.

- **`featuresAt(latlng)`** gives the features at a place at once, if the camera sees it.
- **The geometry is that of the drawing,** without the details that cannot be seen. For an exact one, ask the service for it with the `id`.
- **While the layer is hidden** because the camera moves, it has no hit.

### Layers of your app

Canvases, entities and imagery that your app adds itself can take part too, in the same order. `@mapez/cesium-wc/interactions` works with any `Viewer` or `CesiumWidget`, with and without the elements:

```js
import { Entity } from "cesium";
import { interactionsOf } from "@mapez/cesium-wc/interactions";

const interactions = interactionsOf(viewer);

// A canvas over the globe
const registration = interactions.add({
  element: canvas,
  hitTest: (point) => aircraft.find((one) => one.isAt(point)),
  on: { click: ({ hit, latlng }) => open(hit, latlng) },
});

// Entities
interactions.add({
  scene: true,
  hitTest(point, { pick }) {
    const id = pick()?.id;
    return id instanceof Entity && id;
  },
  on: { click: ({ hit: entity }) => (viewer.selectedEntity = entity) },
});

// An imagery layer
interactions.add({
  imagery: imageryLayer,
  hitTest: (point, { latlng, signal }) => askYourServer(latlng, signal),
  on: { click: ({ hit }) => show(hit) },
});

// When the canvas is removed
registration.remove();
```

| A layer with | Its place among the others                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| `element`    | Above all that CesiumJS draws. Several elements have the order of the page, with their `z-index`            |
| `scene`      | Above all imagery, such as entities, models and 3D tiles. Of several, the last one that was added is on top |
| `imagery`    | That of the `ImageryLayer`, or of the one that a function gives, if it is replaced from time to time        |

- **Entities take part only when you add a layer for them,** as above. Without it, a click on an entity is a click on what is behind it.
- **`pick()`** gives what `scene.pick` of CesiumJS gives. It takes a while, so it runs only when a layer calls it, and once for an event. It is fine for clicks, but can be too slow for `pointermove`.
- **A canvas needs `pointer-events: none`.** Otherwise CesiumJS does not get the pointer, and the globe cannot be turned. What gets the pointer itself, such as a button, is above all layers.
- **For the whole map,** `yieldAfter`, `giveUpAfter`, `onWaiting` and `onError` are the second argument of `interactionsOf`.

The rules are those of [`@mapez/leaflet-wc/interactions`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc#layers-of-your-own-that-share-clicks), and come from [`@mapez/interactions`](https://jjwtay.github.io/MapEZ/packages/interactions).

### Clicks that CesiumJS makes

CesiumJS makes clicks of its own when a button goes down and up. They do not follow the order of the layers: the `LEFT_CLICK` of a `ScreenSpaceEventHandler` comes also where a layer has taken the `click`, and a `Viewer` still selects an entity there. Use `click` of the elements or `interactionsOf` in its place. To keep a `Viewer` from selecting entities:

```js
import { ScreenSpaceEventType } from "cesium";

viewer.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_CLICK);
```

## The objects of CesiumJS

`element.cesium` is the object of CesiumJS: the `CesiumWidget` of a map, the `ImageryLayer` of a layer, and the `Billboard` of a marker. That of a feature layer is a `FeatureOverlay`, with its `canvas` and an `errorEvent`, and that of a popup has the `element` over the globe. The object is there while the element is on the page and has what it needs. Each new one is told with the event `cesium-ready`:

```ts
document.querySelector("cesium-map").addEventListener("cesium-ready", ({ detail: widget }) => {
  widget.scene.globe.enableLighting = true;
});
```

Removing a map from the page destroys its globe. When the element comes back, it makes a new one with the same view and layers.

Without WebGL, CesiumJS shows a message in place of the globe. `cesium` is `undefined` then, and the error is in the console.

## TypeScript

With `@mapez/cesium-wc` or `@mapez/cesium-wc/define` imported, a tag name gives the class of the element, with its options and events:

```ts
import "@mapez/cesium-wc/define";

const map = document.querySelector("cesium-map"); // MapElement | null
const layer = document.createElement("cesium-tile-layer"); // TileLayerElement

layer.url = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
map?.append(layer);
```

`addEventListener` knows the events of each element, such as `cesium-ready` with its object of CesiumJS as `detail`. In a list of different elements, an event has the types of all of them:

```ts
import type { ArcGISFeatureLayerElement, WMSTileLayerElement } from "@mapez/cesium-wc";

function listen(layers: readonly (ArcGISFeatureLayerElement | WMSTileLayerElement)[]) {
  for (const layer of layers) {
    layer.addEventListener("click", ({ hit, latlng }) => console.log(hit[0]?.properties, latlng));
  }
}
```

`<cesium-wmts-tile-layer>` is known with the import that it has of its own. For any other selector, name the class, as in `document.querySelector<TileLayerElement>("#lights")`. For an element of your own, add its tag:

```ts
import { TileLayerElement } from "@mapez/cesium-wc";

class RoadLayer extends TileLayerElement {}
customElements.define("road-layer", RoadLayer);

declare global {
  interface HTMLElementTagNameMap {
    "road-layer": RoadLayer;
  }
}
```

## React 19

The elements work as tags in React 19. Props are properties, so places are arrays. Import `@mapez/cesium-wc/react` once for the types:

```tsx
import { useState } from "react";
import "@mapez/cesium-wc/define";
import "@mapez/cesium-wc/react"; // the types of the tags
import "cesium/Build/Cesium/Widgets/widgets.css";

export function App() {
  const [opacity, setOpacity] = useState(1);

  return (
    <>
      <cesium-map
        position={[46.8, 8.2]}
        height={400_000}
        style={{ height: 400 }}
        oncesium-ready={(event) => console.log(event.detail)}
      >
        <cesium-tile-layer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution="&copy; OpenStreetMap contributors"
          opacity={opacity}
          hitTest={(_point, { latlng }) => latlng && latlng.lat > 47 && "north"}
          onclick={(event) => console.log(event.hit, event.latlng)}
        />
      </cesium-map>
      <input
        type="range"
        max={1}
        step={0.1}
        value={opacity}
        onChange={(event) => setOpacity(event.target.valueAsNumber)}
      />
    </>
  );
}
```

Handlers have the exact name of the event, such as `onclick` in lowercase.

React sets a prop only when it changes, so the camera stays where someone has moved it. For a component that wraps an element, `CesiumElementProps<MapElement>` is the type of its props.

## Your own layers

`ImageryLayerElement` is the base class of elements for an `ImageryLayer`. Give it a layer, and it keeps the order, `opacity` and the rest:

```ts
import { ImageryLayer, GridImageryProvider } from "cesium";
import { ImageryLayerElement } from "@mapez/cesium-wc";

class GridLayerElement extends ImageryLayerElement {
  protected override createLayer(): ImageryLayer {
    return new ImageryLayer(new GridImageryProvider({}), { alpha: this.opacity ?? 1 });
  }
}

customElements.define("my-grid-layer", GridLayerElement);
```

Give the class a `hitTest`, and it has events too. To ask a server, `askServer(latlng, signal)` is enough: the element calls it for `click` and `contextmenu` only, and takes an empty list for no hit.

`LayerElement` is the base class for anything else, such as a canvas or a `Primitive`. It also needs `addLayer`, `removeLayer`, and `placeOf`, which says [where the layer is among the others](#layers-of-your-app).

`ServerTileLayerElement` is the base class of the WMS and WMTS layers, with `featuresAt`, `params` and the options of questions. `ArcGISServiceLayerElement` is that of the map and image layers of ArcGIS.

For options of its own, use `defineOptions` of [`@mapez/element-core`](https://jjwtay.github.io/MapEZ/packages/element-core).
