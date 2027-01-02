# CesiumJS web components

`@mapez/cesium-wc` lets you build a [CesiumJS](https://cesium.com/platform/cesiumjs/) globe in HTML. This guide sets it up, shows two layers of tiles, changes them from JavaScript, adds layers of map servers, listens to clicks, and adds markers with popups. The [package page](/packages/cesium-wc) lists every element and option.

## Set up

```sh
npm install @mapez/cesium-wc cesium
```

CesiumJS loads workers and images while it runs, so your site needs them as files. Copy them to where your build tool takes files from, such as `public` for Vite. Do it again when you update CesiumJS:

```sh
mkdir -p public/cesium
cp -r node_modules/cesium/Build/Cesium/{Assets,ThirdParty,Widgets,Workers} public/cesium/
```

Say in the page where they are, before your own code:

```html
<script>
  window.CESIUM_BASE_URL = "/cesium/";
</script>
<script type="module" src="/main.ts"></script>
```

In that code, register the elements and load the stylesheet of CesiumJS:

```ts
import "cesium/Build/Cesium/Widgets/widgets.css";
import "@mapez/cesium-wc/define";
```

## Show a globe

A `<cesium-map>` holds layers, and the last one is on top. This one has the lights of the cities at night over a map of the streets:

```html
<cesium-map id="map" position="46.8, 8.2" height="2000000" style="height: 400px">
  <cesium-tile-layer
    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    max-zoom="19"
    attribution="&copy; OpenStreetMap contributors"
  ></cesium-tile-layer>
  <cesium-tile-layer
    id="lights"
    url="https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_CityLights_2012/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg"
    max-zoom="8"
    opacity="0.6"
    attribution="NASA EOSDIS GIBS"
  ></cesium-tile-layer>
</cesium-map>
```

`position` and `height` say where the camera is. It looks straight down, unless `pitch` says otherwise.

## Change it

Set attributes or properties; the globe follows:

```ts
const map = document.querySelector("cesium-map");
const lights = document.querySelector("#lights");

lights.opacity = 0.3;
map.append(lights); // on top of all others
map.pitch = -45; // towards the horizon
map.heading = 180; // to the south
```

In TypeScript, a tag name gives the class of the element, as in `querySelector("cesium-map")`. For an `id`, name the class: `querySelector<TileLayerElement>("#lights")`. The [package page](/packages/cesium-wc#typescript) has the details.

Properties of the map say what the camera sees now, so you can keep the view of someone for the next visit:

```ts
const { position, height, heading, pitch, roll } = map;
localStorage.setItem("view", JSON.stringify({ position, height, heading, pitch, roll }));

// Later
Object.assign(map, JSON.parse(localStorage.getItem("view") ?? "{}"));
```

## Add layers of map servers

`<cesium-wms-tile-layer>` shows the images of a WMS, and `<cesium-wmts-tile-layer>` the tiles of a WMTS. The latter is registered on its own:

```ts
import "@mapez/cesium-wc/define-wmts";
```

Here are the parks of Switzerland over its map:

```html
<cesium-map position="46.66, 10.17" height="100000" style="height: 400px">
  <cesium-wmts-tile-layer
    url="https://wmts.geo.admin.ch/EPSG/3857/1.0.0/WMTSCapabilities.xml"
    layer="ch.swisstopo.pixelkarte-farbe"
    attribution="&copy; swisstopo"
  ></cesium-wmts-tile-layer>
  <cesium-wms-tile-layer
    id="parks"
    url="https://wms.geo.admin.ch/"
    layers="ch.bafu.schutzgebiete-paerke_nationaler_bedeutung"
    transparent
    bounds="45.7, 5.8, 47.9, 10.6"
    opacity="0.6"
  ></cesium-wms-tile-layer>
</cesium-map>
```

A WMTS says itself which tiles it has, and where. For a WMS, `bounds` keeps the globe from asking for images of the rest of the world.

Map services and image services of ArcGIS have elements too. Only the address is needed:

```html
<cesium-arcgis-image-layer
  id="heights"
  url="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
  raster-function="Hillshade Elevation Tinted"
></cesium-arcgis-image-layer>
```

The browser draws a layer of a feature service, on a canvas over the globe. So you can choose how it looks:

```html
<cesium-arcgis-feature-layer
  url="https://gis.example/arcgis/rest/services/Roads/FeatureServer/0"
  where="lanes > 2"
></cesium-arcgis-feature-layer>
```

```ts
const roads = document.querySelector("cesium-arcgis-feature-layer");

roads.styleOf = ({ properties }, style) => ({ ...style, width: Number(properties.lanes) });
```

It loads only what the camera sees. The canvas is above all that CesiumJS draws, so mountains and entities do not hide it. The package page has [all about it](/packages/cesium-wc#feature-layers-of-arcgis).

If a service is only for users who log in, its layer says so with the event `cesium-login-needed`. The package page tells [how to log in](/packages/cesium-wc#logins-for-arcgis-servers).

## Listen to clicks

The events of the map say where on the globe they are. In the sky, there is no `latlng`:

```ts
map.addEventListener("click", ({ latlng }) => {
  if (latlng) console.log(latlng.lat, latlng.lng);
});
```

A layer gets clicks once it says what it has at a place. The topmost layer with a hit gets the click, and neither the layers below nor the map hear of it:

```ts
const cities = [
  { name: "Bern", lat: 46.948, lng: 7.4474 },
  { name: "Milan", lat: 45.4642, lng: 9.19 },
];

lights.hitTest = (point, { latlng }) =>
  latlng && cities.find(({ lat, lng }) => Math.hypot(lat - latlng.lat, lng - latlng.lng) < 0.2);
lights.addEventListener("click", ({ hit }) => console.log(hit.name));
```

Layers of a WMS or WMTS need no `hitTest`. They ask their server, and the hit is a list of features:

```ts
const parks = document.querySelector("#parks");

parks.addEventListener("click", ({ hit }) => {
  for (const { properties } of hit) console.log(properties);
});
```

The package page says [what to ask for, and how to read other formats](/packages/cesium-wc#clicks-on-wms-and-wmts-layers).

Layers of ArcGIS ask their service as well. For an image service, the hit is the value of the pixel:

```ts
const heights = document.querySelector("#heights");

heights.addEventListener("click", ({ hit }) => console.log(`${hit.value} m`));
```

A feature layer knows what is under the pointer without its server, so it can follow the pointer:

```ts
roads.addEventListener("pointermove", ({ hit }) => showName(hit[0].properties.name));
```

`hitTest` can also ask a server and give a promise. Canvases, entities and imagery that your app adds itself can [take part too](/packages/cesium-wc#layers-of-your-app).

CesiumJS makes its own clicks, which do not follow this order. If your app uses a `ScreenSpaceEventHandler`, read [what to do about `LEFT_CLICK`](/packages/cesium-wc#clicks-that-cesiumjs-makes).

## Add markers and popups

A `<cesium-marker>` is a pin on the ground, or an `image` of your own. A `<cesium-popup>` in it opens with a click:

```html
<cesium-marker latlng="46.948, 7.447" color="crimson">
  <cesium-popup><b>Bern</b> is the capital of Switzerland.</cesium-popup>
</cesium-marker>
```

To add them from data, make the elements:

```ts
for (const { name, lat, lng } of cities) {
  const marker = document.createElement("cesium-marker");
  const popup = document.createElement("cesium-popup");
  marker.latLng = [lat, lng];
  popup.textContent = name;
  marker.append(popup);
  map.append(marker);
}
```

In another layer, a popup opens where that was clicked. `contentOf` gives its text for what was hit there:

```ts
const info = document.createElement("cesium-popup");
info.contentOf = ([park]) => String(park.properties.name);
parks.append(info);
```

The package page has all options of [markers](/packages/cesium-wc#markers) and [popups](/packages/cesium-wc#popups).

## Use CesiumJS directly

What has no element yet is in the objects of CesiumJS. `map.cesium` is the `CesiumWidget`, and `lights.cesium` the `ImageryLayer`:

```ts
import { Cartesian3, Color } from "cesium";

map.cesium.entities.add({
  position: Cartesian3.fromDegrees(7.4474, 46.948),
  point: { pixelSize: 10, color: Color.RED },
});

map.cesium.camera.flyTo({ destination: Cartesian3.fromDegrees(7.4474, 46.948, 20000) });
```

The `entities` of a `CesiumWidget` need CesiumJS 1.123 or later. The elements themselves work with 1.121 or later.

If your app already has a `Viewer`, [give it to the element](/packages/cesium-wc#a-viewer-of-your-own), which then adds its layers to it.
