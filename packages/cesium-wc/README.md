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

It works as [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc) does for Leaflet. So far it has the globe, layers of tiles, and clicks on all of it. WMS, WMTS and ArcGIS will follow.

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

`element.cesium` is the object of CesiumJS: the `CesiumWidget` of a map, and the `ImageryLayer` of a layer. It is there while the element is on the page and has what it needs. Each new one is told with the event `cesium-ready`:

```ts
document.querySelector("cesium-map").addEventListener("cesium-ready", ({ detail: widget }) => {
  widget.scene.globe.enableLighting = true;
});
```

Removing a map from the page destroys its globe. When the element comes back, it makes a new one with the same view and layers.

Without WebGL, CesiumJS shows a message in place of the globe. `cesium` is `undefined` then, and the error is in the console.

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

For options of its own, use `defineOptions` of [`@mapez/element-core`](https://jjwtay.github.io/MapEZ/packages/element-core).
