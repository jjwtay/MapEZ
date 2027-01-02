# Leaflet web components

`@mapez/leaflet-wc` lets you build a [Leaflet 2](https://leafletjs.com/) map in HTML. This guide builds a small map, then changes it from JavaScript. The [package page](/packages/leaflet-wc) lists every element and option.

## Set up

```sh
npm install @mapez/leaflet-wc leaflet@^2.0.0-beta.6
```

```ts
import "leaflet/dist/leaflet.css";
import "@mapez/leaflet-wc/define";
```

## Build a map

A `<leaflet-map>` holds panes, and panes hold layers. Panes stack in child order, so later panes draw over earlier ones. Choose **Map** to see the map this makes:

```html preview
<leaflet-map id="map" center="51.505, -0.09" zoom="13" style="height: 400px">
  <leaflet-pane name="base">
    <leaflet-tile-layer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution="&copy; OpenStreetMap contributors"
    ></leaflet-tile-layer>
  </leaflet-pane>

  <leaflet-pane name="shapes">
    <leaflet-polygon
      latlngs="[[51.509, -0.08], [51.503, -0.06], [51.51, -0.047]]"
      color="#3388ff"
    ></leaflet-polygon>
    <leaflet-marker id="pin" latlng="51.5, -0.09"></leaflet-marker>
  </leaflet-pane>
</leaflet-map>
```

If the address of your tiles needs a key, put it in `url-values`, and its name in the `url`:

```html
<leaflet-tile-layer
  url="https://tiles.example/{z}/{x}/{y}.png?key={apikey}"
  url-values='{"apikey": "…"}'
></leaflet-tile-layer>
```

From code, set the property `urlValues`. The layer is there as soon as each placeholder has a value. The [package page](/packages/leaflet-wc#your-own-values-in-the-address-of-tiles) tells more.

## Add popups and tooltips

Put a popup or tooltip inside a layer to bind it; its children are the content. Give the marker one:

```html
<leaflet-marker id="pin" latlng="51.5, -0.09">
  <leaflet-popup>Hello from <b>London</b>.</leaflet-popup>
  <leaflet-tooltip direction="top">Click me</leaflet-tooltip>
</leaflet-marker>
```

Clicking the marker opens the popup, and its `open` attribute appears; closing the popup removes it. Set `open` yourself to open the popup from code:

```ts
document.querySelector("#pin leaflet-popup").open = true;
```

## Change the icon of a marker

Put an icon in the marker. This is the pin of Leaflet in another color, and HTML as an icon:

```html
<leaflet-marker latlng="51.5, -0.09">
  <leaflet-default-icon color="crimson"></leaflet-default-icon>
</leaflet-marker>

<leaflet-marker latlng="51.51, -0.1">
  <leaflet-div-icon icon-size="30"><b>12</b></leaflet-div-icon>
</leaflet-marker>
```

With `<leaflet-icon>`, it is an image. The [package page](/packages/leaflet-wc#icons-for-markers) has a live example, and the options for the size and the point that is at the `latlng`.

## Draw GeoJSON

Set GeoJSON as `data`. One popup is for all features, and `contentOf` gives its text for each one:

```html
<leaflet-pane name="places">
  <leaflet-geojson><leaflet-popup></leaflet-popup></leaflet-geojson>
</leaflet-pane>
```

```ts
const places = document.querySelector("leaflet-geojson");

places.data = await (await fetch("places.geojson")).json();
places.leafletStyle = ({ properties }) => ({ color: properties.color });
places.querySelector("leaflet-popup").contentOf = ({ feature }) => feature.properties.name;
```

The [package page](/packages/leaflet-wc#geojson) has a live example, and shows how to filter features and draw points in another way.

## Draw many shapes

Put shapes in a `<leaflet-canvas-renderer>` to draw them on one canvas, which is faster than SVG when there are many:

```html
<leaflet-canvas-renderer tolerance="5">
  <leaflet-circle latlng="51.508, -0.11" radius="200"></leaflet-circle>
  <leaflet-polyline latlngs="[[51.51, -0.12], [51.5, -0.08]]"></leaflet-polyline>
</leaflet-canvas-renderer>
```

With the `tolerance`, a click up to 5 pixels next to the thin line is still on it. The [package page](/packages/leaflet-wc#canvas-and-svg) tells what is different on a canvas.

## Add controls

Controls go directly in the map, beside the panes. `position` is the corner, and the children of a `<leaflet-control>` are a control of your own:

```html
<leaflet-map id="map" center="51.505, -0.09" zoom="13" style="height: 400px">
  <!-- the panes -->
  <leaflet-scale-control></leaflet-scale-control>
  <leaflet-zoom-control position="bottomright"></leaflet-zoom-control>
  <leaflet-control position="topright"><button>Print</button></leaflet-control>
</leaflet-map>
```

The zoom control takes the place of the one that the map has on its own. The [package page](/packages/leaflet-wc#controls) has the other controls, and all options.

To let users turn layers on and off, add a `<leaflet-layers-control>`, and give the layers a `layer-name`. Only one of the layers with `base-layer` is shown at a time:

```html
<leaflet-layers-control></leaflet-layers-control>
<leaflet-pane name="base">
  <leaflet-tile-layer layer-name="Streets" base-layer url="…"></leaflet-tile-layer>
  <leaflet-tile-layer layer-name="Satellite" base-layer url="…"></leaflet-tile-layer>
</leaflet-pane>
<leaflet-marker layer-name="Office" latlng="51.5, -0.09"></leaflet-marker>
```

A layer that is turned off has the attribute `hidden`, which you can set too. The [package page](/packages/leaflet-wc#layers-control) has a live example.

## Change it

Set attributes or properties; the map follows:

```ts
const map = document.querySelector("#map");
const pin = document.querySelector("#pin");

map.zoom = 15; // zooms the existing map
pin.setAttribute("latlng", "51.51, -0.1"); // moves the marker
document.querySelector('leaflet-pane[name="shapes"]').remove(); // removes the pane and its layers
```

In TypeScript, a tag name gives the class of the element, as in `querySelector("leaflet-map")`. For an `id`, name the class: `querySelector<MapElement>("#map")`. The [package page](/packages/leaflet-wc#typescript) has the details.

Options Leaflet can change on a live object, such as a marker's position or a tile layer's opacity, update it in place. Others, such as a map's `crs`, replace the Leaflet object; a replaced map keeps its view, panes, layers and controls.

To reorder panes, move their elements:

```ts
const mapElement = document.querySelector("#map");
mapElement.append(mapElement.querySelector('leaflet-pane[name="base"]')); // base now draws on top
```

## Respond to clicks

Listen to a layer element as you would to a button. The event says where on the map it happened:

```ts
pin.addEventListener("click", (event) => console.log(event.latlng));
```

An `onclick` attribute works too. As in Leaflet, a marker with a listener keeps the click from the map, while a shape passes it on; the `bubbling-pointer-events` attribute changes that.

For one listener and one popup for many layers, put them in a `<leaflet-feature-group>`. Its events have the `layer` that was clicked. The [package page](/packages/leaflet-wc#clicks-and-other-pointer-events) lists the other events.

The map has the `latlng` too. A click on a control, or one at the end of a drag, has none:

```ts
map.addEventListener("click", ({ latlng }) => {
  if (latlng) console.log(latlng.lat, latlng.lng);
});
```

## Follow the map

The elements have the other events of Leaflet as well, with the same names:

```ts
map.addEventListener("moveend", () => console.log(map.center, map.zoom));
pin.addEventListener("dragend", () => console.log(pin.latLng));
pin.addEventListener("popupclose", () => console.log("closed"));
```

Your listeners stay when an element replaces its Leaflet object. The [package page](/packages/leaflet-wc#events-of-leaflet) lists the events of each element.

## Ask a server what was clicked

Listen to a WMS layer, and it asks its server what is there. The `hit` is a list of features:

```ts
const wms = document.querySelector("leaflet-wms-tile-layer");

wms.addEventListener("click", (event) => {
  for (const { properties } of event.hit) console.log(properties);
});
```

The server has to have GeoJSON and allow requests from other origins. The [package page](/packages/leaflet-wc#clicks-on-wms-layers) shows how to read GML and other formats.

A WMTS layer does it too. It has ready-made tiles, so you only give it the address of the server and the name of a layer. Many WMTS servers cannot say what is where. A WMS with the same layers can answer for them, as `wms-url`:

```html
<leaflet-wmts-tile-layer
  url="https://wmts.geo.admin.ch/EPSG/3857/1.0.0/WMTSCapabilities.xml"
  layer="ch.bafu.schutzgebiete-paerke_nationaler_bedeutung"
  wms-url="https://wms.geo.admin.ch/"
></leaflet-wmts-tile-layer>
```

This element needs some packages of its own, which the [package page](/packages/leaflet-wc#tiles-of-a-wmts-server) lists.

The layer of a map service of ArcGIS does the same. It shows the tiles of the service, or an image when there are none:

```html
<leaflet-arcgis-map-layer
  url="https://gis.example/arcgis/rest/services/Roads/MapServer"
></leaflet-arcgis-map-layer>
```

The [package page](/packages/leaflet-wc#map-services-of-arcgis) tells how to choose the layers that are shown and asked.

An image service of ArcGIS, such as for heights, gives the value of the pixel:

```ts
const heights = document.querySelector("leaflet-arcgis-image-layer");

heights.addEventListener("click", (event) => console.log(event.hit.value));
```

A layer of a feature service of ArcGIS is drawn by the browser. So it knows what is under the pointer at once, without a question to the server, and you can choose how it looks:

```html
<leaflet-arcgis-feature-layer
  url="https://gis.example/arcgis/rest/services/Roads/FeatureServer/0"
  where="lanes > 2"
></leaflet-arcgis-feature-layer>
```

```ts
const roads = document.querySelector("leaflet-arcgis-feature-layer");

roads.styleOf = ({ properties }, style) => ({ ...style, width: Number(properties.lanes) });
roads.addEventListener("pointermove", (event) => showName(event.hit[0].properties.name));
```

It loads only what the map shows. The [package page](/packages/leaflet-wc#feature-layers-of-arcgis) has all about it.

Other tiles need a `hitTest` to know what is where. It can ask a server too:

```ts
const layer = document.querySelector("leaflet-tile-layer");

layer.hitTest = async (point, { latlng, signal }) => {
  const response = await fetch(`/parcels?lat=${latlng.lat}&lng=${latlng.lng}`, { signal });
  const parcels = await response.json();
  return parcels.length > 0 && parcels; // false is no hit
};
layer.addEventListener("click", (event) => console.log(event.hit));
```

With many such layers, set `drawn-within`. A layer then only asks where it has drawn something within that many pixels of the click, and the pointer is a hand there:

```html
<leaflet-wms-tile-layer
  url="https://ows.example/wms"
  layers="rivers"
  format="image/png"
  transparent
  drawn-within="4"
></leaflet-wms-tile-layer>
```

With several such layers, the topmost one with a hit gets the click. The [package page](/packages/leaflet-wc#clicks-on-tile-layers) tells how long a slow server is waited for, and how to tell all layers instead.

## Let users log in to a server

A service of ArcGIS can be only for users who log in. Its layer then shows nothing and says so with an event, and the rest of the map works as usual. Show your login form when it suits your app, and pass on what the user enters:

```ts
import { logIn } from "@mapez/leaflet-wc";

mapElement.addEventListener("leaflet-login-needed", (event) => {
  event.preventDefault();
  loginButton.hidden = false;
  loginButton.onclick = () => openLoginForm(event.detail.server);
});

// when the user submits the form
await logIn(server, { username, password });
```

All layers on that server then load, and those that you add later have the login too. The [package page](/packages/leaflet-wc#logins-for-arcgis-servers) has the other ways to log in, such as with a token, and tells what happens to the password.

## Draw your own data

For a lot of data, draw it yourself on a canvas that covers all of the map:

```html
<leaflet-canvas-layer id="stations"></leaflet-canvas-layer>
```

```ts
const layer = document.querySelector("#stations");
let points = [];

layer.draw = (context, view) => {
  points = stations.map(({ latlng }) => view.toPoint(latlng));
  for (const { x, y } of points) context.fillRect(x - 2, y - 2, 4, 4);
};
layer.hitTest = (point) => stations[points.findLastIndex((at) => at.distanceTo(point) < 5)];
layer.addEventListener("click", (event) => console.log(event.hit));
```

It draws again when the map has moved. Call `layer.redraw()` when your data has changed. The [package page](/packages/leaflet-wc#a-canvas-for-your-own-data) has a live example, and shows how to make an element of your own from it.

## Let your own layers share clicks

Layers that Leaflet does not know, such as a canvas that you already have, can join a registry. Tile layers and canvas layers with a `hitTest` are in it by themselves. It gives a click to the topmost one that has something there, and to no other:

```ts
import { interactionsOf } from "@mapez/leaflet-wc/interactions";

interactionsOf(map.leaflet).add({
  element: canvas,
  hitTest: (point) => aircraft.find((one) => one.isAt(point)),
  on: { click: (event) => console.log(event.hit, event.latlng) },
});
```

The layers can come later, and can ask a server before they answer. The [package page](/packages/leaflet-wc#layers-of-your-own-that-share-clicks) has the details.

## Use it in React

React 19 can use the elements as tags. Pass options as properties, and handlers as `onclick` in lowercase:

```tsx
<leaflet-marker latLng={[51.5, -0.09]} onclick={(event) => console.log(event.latlng)} />
```

The events of Leaflet work in the same way, such as `onmoveend` on `<leaflet-map>` and `onpopupclose` on a layer.

With TypeScript, import `@mapez/leaflet-wc/react` once for the types of the tags. The [package page](/packages/leaflet-wc#react-19) has the details, with a live example at its top.

## Use Leaflet's API

Each element's `leaflet` property is its Leaflet object. An element creates a new object whenever it has to replace one, and dispatches `leaflet-ready` each time, so set up the current object and listen for later ones:

```ts
const setUp = (marker) => marker.bindPopup("Hello from Leaflet");

if (pin.leaflet) setUp(pin.leaflet);
pin.addEventListener("leaflet-ready", (event) => setUp(event.detail));
```
