# CesiumJS web components

`@mapez/cesium-wc` lets you build a [CesiumJS](https://cesium.com/platform/cesiumjs/) globe in HTML. This guide sets it up, shows two layers of tiles, changes them from JavaScript, and listens to clicks. The [package page](/packages/cesium-wc) lists every element and option.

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

Properties of the map say what the camera sees now, so you can keep the view of someone for the next visit:

```ts
const { position, height, heading, pitch, roll } = map;
localStorage.setItem("view", JSON.stringify({ position, height, heading, pitch, roll }));

// Later
Object.assign(map, JSON.parse(localStorage.getItem("view") ?? "{}"));
```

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

`hitTest` can also ask a server and give a promise. Canvases, entities and imagery that your app adds itself can [take part too](/packages/cesium-wc#layers-of-your-app).

CesiumJS makes its own clicks, which do not follow this order. If your app uses a `ScreenSpaceEventHandler`, read [what to do about `LEFT_CLICK`](/packages/cesium-wc#clicks-that-cesiumjs-makes).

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
