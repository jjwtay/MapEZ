# @mapez/leaflet-wc

Web components for [Leaflet 2](https://leafletjs.com/): build maps in HTML with `<leaflet-map>`, `<leaflet-pane>` and one element per type of layer and control. Every Leaflet option is an attribute and a property, and changing one updates the map.

```html preview
<leaflet-map center="51.505, -0.09" zoom="13" style="height: 400px">
  <leaflet-pane name="base">
    <leaflet-tile-layer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      max-zoom="19"
      attribution="&copy; OpenStreetMap contributors"
    ></leaflet-tile-layer>
  </leaflet-pane>
  <leaflet-pane name="shapes">
    <leaflet-circle latlng="51.508, -0.11" radius="500" color="red"></leaflet-circle>
    <leaflet-marker latlng="51.5, -0.09" leaflet-title="Hello"></leaflet-marker>
  </leaflet-pane>
</leaflet-map>
```

```js preview
const map = document.querySelector("leaflet-map");
const popup = document.createElement("leaflet-popup");
const type = document.createElement("code");
popup.append(type);
map.append(popup);

for (const element of map.querySelectorAll("leaflet-circle, leaflet-marker")) {
  element.addEventListener("click", (event) => {
    type.textContent = `<${element.localName}>`;
    popup.latLng = event.latlng;
    popup.open = true;
  });
}
```

The same map in React 19, with click handlers on the tags:

```tsx preview
import { useState } from "react";
import type { LayerPointerEvent } from "@mapez/leaflet-wc";
import "@mapez/leaflet-wc/define";
import "@mapez/leaflet-wc/react"; // the types of the tags
import "leaflet/dist/leaflet.css";

export function App() {
  const [clicked, setClicked] = useState<{ tag: string; event: LayerPointerEvent }>();

  return (
    <leaflet-map center={[51.505, -0.09]} zoom={13} style={{ height: 400 }}>
      <leaflet-pane name="base">
        <leaflet-tile-layer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution="&copy; OpenStreetMap contributors"
        />
      </leaflet-pane>
      <leaflet-pane name="shapes">
        <leaflet-circle
          latLng={[51.508, -0.11]}
          radius={500}
          color="red"
          onclick={(event) => setClicked({ tag: "leaflet-circle", event })}
        />
        <leaflet-marker
          latLng={[51.5, -0.09]}
          leafletTitle="Hello"
          onclick={(event) => setClicked({ tag: "leaflet-marker", event })}
        />
      </leaflet-pane>
      {clicked && (
        <leaflet-popup key={clicked.event.timeStamp} latLng={clicked.event.latlng} open>
          <code>{`<${clicked.tag}>`}</code>
        </leaflet-popup>
      )}
    </leaflet-map>
  );
}
```

See [React 19](#react-19) for how props and events work, and for TypeScript with React.

## Install

```sh
npm install @mapez/leaflet-wc leaflet@^2.0.0-beta.6
```

`leaflet` 2 (2.0.0-beta.6 or later) is a peer dependency. Leaflet 1 is not supported.

Register the elements, and load Leaflet's stylesheet:

```ts
import "leaflet/dist/leaflet.css";
import "@mapez/leaflet-wc/define"; // registers the elements

// or, to choose when:
import { defineLeafletElements } from "@mapez/leaflet-wc";
defineLeafletElements();
```

Only [`<leaflet-wmts-tile-layer>`](#tiles-of-a-wmts-server) has an import of its own, because it needs other packages.

## Elements

Each element class follows Leaflet's class hierarchy:

| Element                          | Class                       | Leaflet class        | Extends                     | Needs                               |
| -------------------------------- | --------------------------- | -------------------- | --------------------------- | ----------------------------------- |
| `<leaflet-map>`                  | `MapElement`                | `Map`                | `LeafletElement`            | a size                              |
| `<leaflet-pane>`                 | `PaneElement`               | a map pane           | `HTMLElement`               |                                     |
| `<leaflet-tile-layer>`           | `TileLayerElement`          | `TileLayer`          | `GridLayerElement`          | `url`                               |
| `<leaflet-wms-tile-layer>`       | `WMSTileLayerElement`       | `WMSTileLayer`       | `TileLayerElement`          | `url`                               |
| `<leaflet-wmts-tile-layer>`      | `WMTSTileLayerElement`      | `TileLayer`          | `TileLayerElement`          | `url`, `layer`                      |
| `<leaflet-wms-worker-layer>`     | `WMSWorkerLayerElement`     | `GridLayer`          | `WorkerLayerElement`        | `client`, `layers`                  |
| `<leaflet-wmts-worker-layer>`    | `WMTSWorkerLayerElement`    | `GridLayer`          | `WorkerLayerElement`        | `client`, `layers`                  |
| `<leaflet-arcgis-map-layer>`     | `ArcGISMapLayerElement`     | `Layer`              | `ArcGISServiceLayerElement` | `url`                               |
| `<leaflet-arcgis-image-layer>`   | `ArcGISImageLayerElement`   | `Layer`              | `ArcGISServiceLayerElement` | `url`                               |
| `<leaflet-arcgis-feature-layer>` | `ArcGISFeatureLayerElement` | `Layer`              | `ArcGISLayerElement`        | `url`                               |
| `<leaflet-canvas-layer>`         | `CanvasLayerElement`        | `Layer`              | `InteractiveLayerElement`   | `draw`                              |
| `<leaflet-image-overlay>`        | `ImageOverlayElement`       | `ImageOverlay`       | `LayerElement`              | `url`, `bounds`                     |
| `<leaflet-video-overlay>`        | `VideoOverlayElement`       | `VideoOverlay`       | `ImageOverlayElement`       | `url` or `<video>`, `bounds`        |
| `<leaflet-svg-overlay>`          | `SVGOverlayElement`         | `SVGOverlay`         | `ImageOverlayElement`       | a child `<svg>`, `bounds`           |
| `<leaflet-marker>`               | `MarkerElement`             | `Marker`             | `LayerElement`              | `latlng`                            |
| `<leaflet-icon>`                 | `IconElement`               | `Icon`               | `MarkerIconElement`         | a marker parent, `icon-url`         |
| `<leaflet-default-icon>`         | `DefaultIconElement`        | `DefaultIcon`        | `IconElement`               | a marker parent                     |
| `<leaflet-div-icon>`             | `DivIconElement`            | `DivIcon`            | `MarkerIconElement`         | a marker parent                     |
| `<leaflet-polyline>`             | `PolylineElement`           | `Polyline`           | `PathElement`               | `latlngs`                           |
| `<leaflet-polygon>`              | `PolygonElement`            | `Polygon`            | `PolylineElement`           | `latlngs`                           |
| `<leaflet-rectangle>`            | `RectangleElement`          | `Rectangle`          | `PolygonElement`            | `bounds`                            |
| `<leaflet-circle-marker>`        | `CircleMarkerElement`       | `CircleMarker`       | `PathElement`               | `latlng`                            |
| `<leaflet-circle>`               | `CircleElement`             | `Circle`             | `CircleMarkerElement`       | `latlng`                            |
| `<leaflet-canvas-renderer>`      | `CanvasRendererElement`     | `Canvas`             | `RendererElement`           |                                     |
| `<leaflet-svg-renderer>`         | `SVGRendererElement`        | `SVG`                | `RendererElement`           |                                     |
| `<leaflet-layer-group>`          | `LayerGroupElement`         | `LayerGroup`         | `GroupElement`              |                                     |
| `<leaflet-feature-group>`        | `FeatureGroupElement`       | `FeatureGroup`       | `GroupElement`              |                                     |
| `<leaflet-geojson>`              | `GeoJSONElement`            | `GeoJSON`            | `LayerElement`              | `data`                              |
| `<leaflet-control>`              | `CustomControlElement`      | `Control`            | `ControlElement`            |                                     |
| `<leaflet-scale-control>`        | `ScaleControlElement`       | `ScaleControl`       | `ControlElement`            |                                     |
| `<leaflet-zoom-control>`         | `ZoomControlElement`        | `ZoomControl`        | `ControlElement`            |                                     |
| `<leaflet-attribution-control>`  | `AttributionControlElement` | `AttributionControl` | `ControlElement`            |                                     |
| `<leaflet-fullscreen-control>`   | `FullscreenControlElement`  | `FullscreenControl`  | `ControlElement`            |                                     |
| `<leaflet-layers-control>`       | `LayersControlElement`      | `LayersControl`      | `ControlElement`            |                                     |
| `<leaflet-popup>`                | `PopupElement`              | `Popup`              | `DivOverlayElement`         | a layer element parent, or `latlng` |
| `<leaflet-tooltip>`              | `TooltipElement`            | `Tooltip`            | `DivOverlayElement`         | a layer element parent, or `latlng` |

`LeafletElement`, `LayerElement`, `GridLayerElement`, `PathElement`, `GroupElement`, `DivOverlayElement`, `ControlElement`, `MarkerIconElement` and `RendererElement` are abstract base classes, mirroring Leaflet's `Evented`, `Layer`, `GridLayer`, `Path`, `LayerGroup`, `DivOverlay`, `Control`, `Icon` and `Renderer`. `ContentElement` is the base of the elements for overlays, controls and icons, whose children can be shown elsewhere on the map. `InteractiveLayerElement`, between `LayerElement` and the grid, canvas and ArcGIS layers, adds [`hitTest`](#clicks-on-tile-layers). `ArcGISLayerElement` is the base of all three ArcGIS layers, with `ArcGISServiceLayerElement` for the two whose server makes the images, and `WorkerLayerElement` that of both layers of a worker. An element without what it needs adds nothing until it gets it.

## Maps and panes

`<leaflet-map>` renders the map in a container that fills it, so give it a size. Its children are panes, layers and [controls](#controls).

`<leaflet-pane>` creates a Leaflet pane (`map.createPane`), and the layers inside it go in that pane. Panes stack by child order: the first gets z-index 400, the next 401, and so on, above Leaflet's tile pane (200) and below its marker, tooltip and popup panes (600 and up). Adding, moving or removing panes restacks them. A pane without a `name` gets a generated one; naming one of Leaflet's panes, such as `overlayPane`, uses it rather than creating one.

Layers can also go directly in the map, where their own `pane` option applies, or in a [group](#groups). Shapes can go in a [renderer](#canvas-and-svg). Any layer can be [`hidden`](#hidden-layers).

## Options: attributes and properties

Every Leaflet option is an attribute in kebab-case and a property in camelCase, typed from Leaflet's own types:

```js
tiles.setAttribute("max-zoom", "18");
tiles.maxZoom = 18;
```

Attribute values are text:

| Kind    | Example                                                         |
| ------- | --------------------------------------------------------------- |
| number  | `zoom="13"`                                                     |
| boolean | `no-wrap`, `no-wrap="true"`, `dragging="false"`                 |
| latlng  | `latlng="51.5, -0.09"` or `"[51.5, -0.09]"`                     |
| bounds  | `bounds="south, west, north, east"` or `"[[s, w], [n, e]]"`     |
| latlngs | `latlngs="[[51.5, -0.1], [51.6, -0.2]]"` (JSON)                 |
| point   | `auto-pan-padding="20, 30"`                                     |
| CRS     | `crs="EPSG4326"` (`EPSG3857`, `EPSG4326`, `EPSG3395`, `Simple`) |

Invalid values are ignored with a console warning. Options whose values are objects, such as a path's `renderer`, are properties only.

Seven Leaflet options share a name with an `HTMLElement` property, so they are prefixed with `leaflet`: `leafletTitle` (marker and layers control), `leafletDraggable` (marker), `leafletClassName` (tile and image layers, shapes, popups, tooltips and icons), `leafletPrefix` (attribution control), `leafletStyle` (GeoJSON), `leafletTranslate` (property only) and `leafletAriaKeyShortcuts` (map). Their attributes are `leaflet-title`, `leaflet-draggable`, `leaflet-class-name`, `leaflet-prefix`, `leaflet-style` and `leaflet-aria-key-shortcuts`. `onEachFeature` of GeoJSON is `leafletOnEachFeature`, because React takes a name that starts with `on` for that of an event.

## Reactivity

Changing an option updates the Leaflet object in place when Leaflet has a way to:

| Element              | Updated in place                                                                                                                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| map                  | `center`, `zoom` (no animation), `min-zoom`, `max-zoom`, `max-bounds`, interaction handlers (`dragging`, `scroll-wheel-zoom`, …), `zoom-control`, `attribution-control`, and options Leaflet reads on use (`zoom-snap`, `zoom-delta`, `inertia`, …) |
| all layers           | `hidden`, `layer-name`, `base-layer`                                                                                                                                                                                                                |
| grid and tile layers | `url`, `url-values`, `opacity`, `z-index`, `hitTest`                                                                                                                                                                                                |
| WMS tile layer       | WMS parameters (`layers`, `styles`, `format`, `transparent`, `version`, …), `params`, and `info-format`, `query-layers`, `feature-count`, `readInfo`                                                                                                |
| WMTS tile layer      | `layer-style`, `format`, `dimensions`, and `info-format`, `wms-url`, `query-layers`, `feature-count`, `readInfo`                                                                                                                                    |
| worker layers        | `layers`, `styles`, `info-format`, `query-layers`, `feature-count`                                                                                                                                                                                  |
| ArcGIS map layer     | `layers`, `format`, `transparent`, `params`, `opacity`, `z-index`, `query-layers`, `tolerance`, `hitTest`                                                                                                                                           |
| ArcGIS image layer   | `raster-function`, `bands`, `format`, `params`, `opacity`, `z-index`, `query-raster-function`, `hitTest`                                                                                                                                            |
| ArcGIS feature layer | `where`, `fields`, `params`, `styleOf`, `opacity`, `tolerance`, `hitTest`                                                                                                                                                                           |
| canvas layer         | `draw`, `hitTest`                                                                                                                                                                                                                                   |
| image overlay        | `url`, `bounds`, `opacity`, `z-index`                                                                                                                                                                                                               |
| video overlay        | `bounds`, `opacity`, `z-index`, `autoplay`, `controls`, `loop`, `muted`, `plays-inline`, `keep-aspect-ratio`                                                                                                                                        |
| marker               | `latlng`, `opacity`, `z-index-offset`, `rotation`, `icon`, `leaflet-draggable`, and the element for an icon in it                                                                                                                                   |
| GeoJSON              | `data`, `leaflet-style`, `pointToLayer`, `leafletOnEachFeature`, `filter`, `coordsToLatLng`, `markers-inherit-options`                                                                                                                              |
| controls             | `position`                                                                                                                                                                                                                                          |
| attribution control  | `position`, `leaflet-prefix`                                                                                                                                                                                                                        |
| layers control       | `position`, `collapse-delay`, `auto-z-index`, `sort-layers`, `sortFunction`, and the layers in it                                                                                                                                                   |
| popup                | `latlng`, `open`, `contentOf`, `offset`, `max-width`, `min-width`, `max-height`, `auto-pan`, `auto-pan-padding`, `auto-close`                                                                                                                       |
| tooltip              | `latlng`, `open`, `contentOf`, `offset`, `direction`, `opacity`                                                                                                                                                                                     |
| paths                | style options (`color`, `weight`, `fill-color`, `dash-array`, …), plus `latlngs`, `bounds`, `latlng`, `radius`                                                                                                                                      |

Any other change replaces the Leaflet object, once per task however many options changed. A replaced map keeps its view, panes, layers and controls. Removing an attribute, or setting a property to `undefined`, restores Leaflet's default.

A value that the option has already changes nothing: a new array or object with the same in it does not replace the Leaflet object or load anything again. A map that is already at a `center` or `zoom`, and a marker that is already at a `latlng`, do not move and have no events of it. Only an object of a class, such as a `crs`, a `renderer` or a `client`, always counts as a new value.

The map's `center` and `zoom` and a marker's `latlng` read the Leaflet object's current state, so they stay right as the user pans, zooms and drags. When the element replaces the object, or is removed and added back, the new object starts from that state.

A new `crs` keeps the view of the map. If the center is not on the map of the new CRS, such as Europe on a map of the Arctic, the map moves to the middle of the bounds of the CRS.

## Leaflet objects and events

Each element's `leaflet` property is its Leaflet object (`L.Map`, `L.TileLayer`, …) while it is in a map, or `undefined`. A pane's is its pane element, and that of a [`hidden`](#hidden-layers) layer is not on the map.

Whenever an element creates a Leaflet object, including when it replaces one, it dispatches a `leaflet-ready` event whose `detail` is the new object. An element already in the document has fired it, so set up the current object too:

```js
const setUp = (map) => map.on("zoomlevelschange", () => console.log(map.getMaxZoom()));

if (map.leaflet) setUp(map.leaflet);
map.addEventListener("leaflet-ready", (event) => setUp(event.detail));
```

Most events of Leaflet do not need this, since the elements [have them too](#events-of-leaflet).

## Clicks and other pointer events

Layer elements get the pointer events of what they draw, so listen to them like any other element, with an attribute or `addEventListener`:

```html
<leaflet-marker latlng="51.5, -0.09" onclick="console.log(event.latlng)"></leaflet-marker>
```

```js
polygon.addEventListener("click", (event) => console.log(event.latlng, event.shiftKey));
```

The events are `click`, `dblclick`, `contextmenu`, `pointerdown`, `pointerup`, `pointermove`, `pointerover`, `pointerout`, `keydown` and `keyup`. Pointer events also have Leaflet's `latlng`, `containerPoint`, `layerPoint` and `originalEvent`. Listeners stay when the element replaces its Leaflet object. Image, video and SVG overlays need `interactive`, as in Leaflet; [tile layers](#clicks-on-tile-layers) and [canvas layers](#a-canvas-for-your-own-data) need a `hitTest`, and [WMS layers](#clicks-on-wms-layers) ask their server.

Whether the map also gets a `click`, `dblclick`, `contextmenu`, `pointerover` or `pointerout` follows Leaflet, for listeners on `<leaflet-map>` and on its Leaflet map alike:

- A marker and a hit of a tile or canvas layer keep the event; shapes and other layers pass it on. Set `bubbling-pointer-events` to `true` or `false` to change that.
- `event.stopPropagation()` keeps any event from the map, and from the [groups](#groups) that the layer is in.
- An element without a listener leaves the event to the map.

An event that is kept from the map does not reach the rest of the page either.

`<leaflet-map>` itself gets the browser's own events, with the `latlng`, `containerPoint` and `layerPoint` of Leaflet:

```js
map.addEventListener("click", ({ latlng }) => {
  if (latlng) console.log(latlng.lat, latlng.lng);
});
```

- **Without a `latlng`** are those that Leaflet's map does not get: a click on a control, one at the end of a drag, and one that a layer has for itself, such as a marker with a popup.
- **Listen on the element itself.** A listener further out, such as React's `onClick`, gets the event without a `latlng` unless the element has one too.
- **A listener for `contextmenu`** keeps the browser from showing its own menu, as in Leaflet.

Listen on the layer element itself, or on a [`<leaflet-feature-group>`](#groups) around it: the events don't bubble to `<leaflet-pane>` or other parents. Define the elements before you call `addEventListener`; attributes such as `onclick` work either way.

## Events of Leaflet

The elements have the events of Leaflet, with the same names and what Leaflet says with them:

```js
map.addEventListener("moveend", () => console.log(map.center, map.zoom));
marker.addEventListener("dragend", ({ distance }) => console.log(marker.latLng, distance));
tiles.addEventListener("tileerror", ({ coords, error }) => console.log(coords, error));
```

| Element                  | Events                                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| map: view                | `movestart`, `move`, `moveend`, `zoomstart`, `zoom`, `zoomend`, `dragstart`, `drag`, `dragend`, `resize`        |
| map: what is on it       | `layeradd`, `layerremove`, `popupopen`, `popupclose`, `tooltipopen`, `tooltipclose`                             |
| map: its controls        | `baselayerchange`, `overlayadd`, `overlayremove`, `enterfullscreen`, `exitfullscreen`                           |
| map: others              | `locationfound`, `locationerror`, `boxzoomstart`, `boxzoomend`                                                  |
| marker                   | `dragstart`, `drag`, `dragend`, `movestart`, `move`, `moveend`                                                  |
| tile and grid layers     | `loading`, `load`, `tileloadstart`, `tileload`, `tileerror`, `tileunload`, `tileabort`                          |
| layers of ArcGIS         | `loading`, `load`                                                                                               |
| image and video overlays | `load`, `error`                                                                                                 |
| all layers               | `popupopen`, `popupclose`, `tooltipopen`, `tooltipclose`, for a feature group and GeoJSON also with the `layer` |

- **They do not bubble.** Listen on the element that has the event. An event of a marker does not get to the map, but Leaflet tells its map of popups, tooltips and layers too.
- **Listeners stay** when the element replaces its Leaflet object. A popup or tooltip that is open again afterwards has no events of that.
- **Set values in them** as you like. A map that is set to where it is does not move again.
- **The first view of a map** has no events, since it is there as soon as the map is. Use `leaflet-ready` for it. Tiles that are loading at once do have them, if you listen before the layer is in a map.
- **As an attribute,** only those work that the browser knows from other elements, such as `onload` and `ondragend`. For others, such as `moveend`, use `addEventListener`.
- **Something dragged in the map,** such as a picture in your own control, has a `dragstart` of the browser, which bubbles. Its `target` is not the map.
- **Any other event** of Leaflet needs the [`leaflet` property](#leaflet-objects-and-events).

## TypeScript

With `@mapez/leaflet-wc` or `@mapez/leaflet-wc/define` imported, a tag name gives the class of the element, with its options and events:

```ts
import "@mapez/leaflet-wc/define";

const map = document.querySelector("leaflet-map"); // MapElement | null
const layer = document.createElement("leaflet-tile-layer"); // TileLayerElement

layer.url = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
map?.querySelector("leaflet-pane")?.append(layer);
```

`addEventListener` knows the events of each element, such as `popupopen` with its `popup`, and `leaflet-ready` with its Leaflet object as `detail`. In a list of different elements, an event has the types of all of them:

```ts
import type { ArcGISFeatureLayerElement, WMSTileLayerElement } from "@mapez/leaflet-wc";

function listen(layers: readonly (ArcGISFeatureLayerElement | WMSTileLayerElement)[]) {
  for (const layer of layers) {
    layer.addEventListener("click", ({ hit, latlng }) => console.log(hit[0]?.properties, latlng));
  }
}
```

`<leaflet-wmts-tile-layer>` is known with the import that it has of its own. For any other selector, name the class, as in `document.querySelector<MarkerElement>("#pin")`. For an element of your own, add its tag:

```ts
import { TileLayerElement } from "@mapez/leaflet-wc";

class RoadLayer extends TileLayerElement {}
customElements.define("road-layer", RoadLayer);

declare global {
  interface HTMLElementTagNameMap {
    "road-layer": RoadLayer;
  }
}
```

## React 19

The elements work as tags in React 19, which passes props to custom elements as properties. Earlier versions of React are not supported.

- **Options:** use the property names, with values rather than text: `center={[51.505, -0.09]}`, `latLng={position}`, `maxZoom={19}`.
- **Events:** use `on` and the event's exact name, in lowercase: `onclick`, `onmoveend`, `onpopupclose`, `onleaflet-ready`. React's own `onClick` does nothing on layer elements, because their events don't bubble, and on `<leaflet-map>` it has no `latlng`.
- **Popups, tooltips, `<leaflet-control>` and `<leaflet-div-icon>`:** the element moves its children to where they are shown. React can still change, add and remove them, and its handlers on them work, such as `onClick`. Leaflet keeps some events of popups and controls from the page, though: use `onPointerDownCapture`, `onDoubleClickCapture`, `onContextMenuCapture` and `onWheelCapture`, because these do not run without `Capture`.
- **Functions of `<leaflet-geojson>`:** keep `pointToLayer`, `filter`, `coordsToLatLng` and `leafletOnEachFeature` the same between renders, such as with `useCallback` or outside of the component. With a new one, all features are made again.
- **Layers that users turn off:** [the layers control](#layers-control) sets `hidden` without React knowing, like Leaflet closes a popup. A layer stays off when your component renders again with the same `hidden`.
- **The view in a state:** set it in `onmoveend`, as below. Without that, a map that the user has moved stays there when your component renders again with the same `center` and `zoom`, but goes back for a new array.
- **Reopening a popup:** Leaflet can close a popup without React knowing. Give it a new `key` to open a new one, as the example at the top does, or keep `open` in a state that `onpopupclose` of its layer, or of the map, changes.

```tsx
import { useState } from "react";
import type { LatLngExpression } from "leaflet";
import { MapElement } from "@mapez/leaflet-wc";

export function Map() {
  const [center, setCenter] = useState<LatLngExpression>([51.505, -0.09]);
  const [open, setOpen] = useState(false);

  return (
    <leaflet-map
      center={center}
      zoom={13}
      onmoveend={({ target }) => {
        if (target instanceof MapElement && target.center) setCenter(target.center);
      }}
    >
      <leaflet-marker
        latLng={[51.5, -0.09]}
        onpopupopen={() => setOpen(true)}
        onpopupclose={() => setOpen(false)}
      >
        <leaflet-popup open={open}>Hello</leaflet-popup>
      </leaflet-marker>
    </leaflet-map>
  );
}
```

For TypeScript, import the types of the tags once, anywhere in your project. They need `@types/react` 19:

```ts
import "@mapez/leaflet-wc/react";
```

They cover every element's options and events, and leave out `onClick` and React's other handlers on layers, so using one is a type error. The `event.hit` of a WMS, WMTS or ArcGIS map layer is a list of `LayerFeature`, that of an ArcGIS feature layer a list of `ShapeFeature`, and that of an ArcGIS image layer a `PixelValue`. Events of feature groups and GeoJSON have the `layer`. That of another tile layer or a canvas layer is `unknown`, unless the handler says what it is, as in `onclick={(event: LayerHitEvent<Aircraft>) => …}`. For a component that wraps an element, `LeafletElementProps<MarkerElement>` is the type of its props:

```tsx
import type { MarkerElement } from "@mapez/leaflet-wc";
import type { LeafletElementProps } from "@mapez/leaflet-wc/react";

export function Pin(props: LeafletElementProps<MarkerElement>) {
  return <leaflet-marker riseOnHover {...props} />;
}
```

## Your own values in the address of tiles

The `url` of a `<leaflet-tile-layer>` can have placeholders of your own, such as a key or the name of a style. Their values are in `url-values`, a JSON object:

```html
<leaflet-tile-layer
  url="https://tiles.example/{style}/{z}/{x}/{y}.png?key={apikey}"
  url-values='{"style": "light", "apikey": "…"}'
></leaflet-tile-layer>
```

```js
tiles.urlValues = { style: "dark", apikey };
```

- **Without a value for each placeholder,** there is no layer, and the console says which one is missing. While a key is still loading, set it to `undefined`: then the layer waits for it without the message.
- **The values are put in as they are.** Use `encodeURIComponent()` for one that can have characters such as `&` in it.
- **They are not secret.** Everyone who can see the map can see the addresses of its tiles, so let your provider limit a key to your site.
- **For a WMS or a WMTS,** the values are for the address of the server. Parameters of its requests go in `params`.

## Icons for markers

A marker is a blue pin, unless there is an element for an icon in it:

```html preview
<leaflet-map center="51.507, -0.1" zoom="14" style="height: 400px">
  <leaflet-tile-layer
    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    attribution="&copy; OpenStreetMap contributors"
  ></leaflet-tile-layer>

  <leaflet-marker latlng="51.5138, -0.0984">
    <leaflet-default-icon color="crimson"></leaflet-default-icon>
  </leaflet-marker>

  <leaflet-marker latlng="51.5033, -0.1196">
    <leaflet-div-icon icon-size="30">
      <b style="line-height: 28px; margin-left: 6px">12</b>
    </leaflet-div-icon>
  </leaflet-marker>

  <leaflet-marker latlng="51.5055, -0.0754">
    <leaflet-div-icon icon-size="40" leaflet-class-name="">
      <span style="font-size: 36px; line-height: 1">🏰</span>
    </leaflet-div-icon>
    <leaflet-popup>The Tower of London</leaflet-popup>
  </leaflet-marker>
</leaflet-map>
```

- **`<leaflet-default-icon>`** is the pin of Leaflet, in the CSS `color` that you give.
- **`<leaflet-div-icon>`** is HTML: its children are the icon. By default it is a small white square with a border. Give it an `icon-size`, and a `leaflet-class-name` for your own CSS instead of that look. An empty one leaves only your content.
- **`<leaflet-icon>`** is an image, which can have a shadow:

```html
<leaflet-marker latlng="51.5, -0.09">
  <leaflet-icon
    icon-url="leaf.png"
    icon-size="38, 95"
    icon-anchor="22, 94"
    popup-anchor="-3, -76"
    shadow-url="leaf-shadow.png"
    shadow-size="50, 64"
    shadow-anchor="4, 62"
  ></leaflet-icon>
</leaflet-marker>
```

All of them have these options:

| Option               | What it is                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `icon-size`          | The width and height in pixels, or one number for both. With `auto`, it is that of the image, the content or your CSS.           |
| `icon-anchor`        | The point of the icon that is at the `latlng`, in pixels from the top left. It is the middle by default, if the icon has a size. |
| `popup-anchor`       | Where popups open, in pixels from the `icon-anchor`.                                                                             |
| `tooltip-anchor`     | Where tooltips at the side are, in pixels from the `icon-anchor`.                                                                |
| `leaflet-class-name` | The class of the icon, for your CSS.                                                                                             |

When an option changes, the marker gets a new icon, and stays the same itself. A popup or tooltip that is open moves with it. The children of a `<leaflet-div-icon>` are moved into the marker, and you can change them as those of a [popup](#popups-and-tooltips), without a new icon:

```js
document.querySelector("leaflet-div-icon").textContent = "13";
```

Without the element, the marker has the icon of its `icon` property again, which takes any Leaflet `Icon`, or else the blue pin. With several elements, the first one counts.

For an icon of your own, such as of a plugin, extend `MarkerIconElement`:

```ts
import type { IconOptions } from "leaflet";
import { MarkerIconElement } from "@mapez/leaflet-wc";

class StarIconElement extends MarkerIconElement<StarIcon> {
  protected override createIcon(): StarIcon {
    return new StarIcon(this.leafletOptions<IconOptions>());
  }
}
customElements.define("star-icon", StarIconElement);
```

## Popups and tooltips

Put a `<leaflet-popup>` or `<leaflet-tooltip>` inside a layer element to bind it to that layer: the popup opens when the layer is clicked, the tooltip while it is hovered (or always, with `permanent`). Put one directly in a map or pane, with a `latlng`, for a standalone overlay. The element's children are its content:

```html
<leaflet-marker latlng="51.5, -0.09">
  <leaflet-popup open max-width="200"><b>Hello!</b> I am a popup.</leaflet-popup>
  <leaflet-tooltip direction="top">Hover text</leaflet-tooltip>
</leaflet-marker>

<leaflet-popup latlng="51.51, -0.08" open>A standalone popup.</leaflet-popup>
```

The content stays the element's own nodes, moved into the overlay while it exists, so you can change them like any other DOM and the overlay updates. They move back when the overlay is removed.

To replace all of the content, use `replaceChildren()`, `textContent`, `innerHTML` or `innerText` of the element, which also read it. `append()` adds to it:

```js
popup.replaceChildren("Loading…");
popup.innerHTML = "<b>Hello again!</b>";
```

Single children can be changed with `removeChild()`, `insertBefore()` and `replaceChild()`, so the children of a popup can come and go in React as well. Members that look for children, such as `firstChild`, `children` and `querySelector()`, do not find the content while it is in the overlay.

The `open` attribute works like `<details open>`: set it, or the `open` property, to open the overlay, and remove it to close the overlay. When Leaflet opens or closes the overlay itself, such as on a click, with the close button, or when another popup auto-closes it, the element sets or removes `open` to match, so you can watch the attribute. An overlay keeps its `open` state when its layer or map is replaced, including when a change such as `permanent` replaces the overlay itself.

Popups close others when they open, as in Leaflet; set `auto-close="false"` to keep several open.

The `attribution` of a popup or tooltip is on the map while it is open.

With `interactive`, the layer that a tooltip is bound to gets its clicks too, as if they were on the layer. They go on to the map, unless `bubbling-pointer-events` is `false`. Clicks in a popup never go to the map.

## Groups

Put layers in a group to add, move and remove them together. A group can have other groups in it, and its layers go in the pane that the group is in:

```html
<leaflet-feature-group id="shops">
  <leaflet-marker latlng="51.5, -0.09"></leaflet-marker>
  <leaflet-circle latlng="51.51, -0.1" radius="200"></leaflet-circle>
  <leaflet-popup>One of our shops</leaflet-popup>
</leaflet-feature-group>
```

- **`<leaflet-feature-group>`** has one popup, one tooltip and one listener for all layers in it. Its events have the `layer` that they are on, which is the Leaflet object of one of its elements.
- **`<leaflet-layer-group>`** only keeps layers together. As in Leaflet, it does not get their events, also not for a feature group around it. A popup in it stands alone at its `latlng`.

```js
shops.addEventListener("click", ({ layer }) => {
  const element = [...shops.children].find((child) => child.leaflet === layer);
  console.log(element);
});
```

An event goes to the element of the layer first, and then to the groups, from the inside to the outside. `stopPropagation()` ends that, and keeps the popups of the outer groups closed too. `bubbling-pointer-events` is an option of the layers, and has no effect on a group.

A popup or tooltip with `open` or `permanent` opens on the first layer of the group. When the group is replaced, such as with a new `pane`, its popup closes.

For layers directly in the map, `pane` of a group is that of all layers in it. Panes and controls cannot be in a group.

To use a group of a plugin, extend `GroupElement` and create it in `createLayer()`.

## Canvas and SVG

Leaflet draws shapes as SVG. With many of them, a canvas is faster: put them in a `<leaflet-canvas-renderer>`, which draws all of them on one `<canvas>`.

```html preview
<leaflet-map center="51.505, -0.09" zoom="13" style="height: 400px">
  <leaflet-tile-layer
    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    attribution="&copy; OpenStreetMap contributors"
  ></leaflet-tile-layer>

  <leaflet-canvas-renderer tolerance="5">
    <leaflet-polyline latlngs="[[51.513, -0.13], [51.5, -0.1], [51.51, -0.05]]" color="#e8590c">
      <leaflet-popup>A line on a canvas</leaflet-popup>
    </leaflet-polyline>
    <leaflet-circle latlng="51.5, -0.07" radius="400" color="#5f3dc4">
      <leaflet-popup>A circle on the same canvas</leaflet-popup>
    </leaflet-circle>
  </leaflet-canvas-renderer>
</leaflet-map>
```

| Option      | Elements | What it is                                                                                                                                         |
| ----------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `padding`   | both     | How much to draw around what the map shows, as a part of its size: `0.1` by default. With more, shapes are there sooner when a user drags the map. |
| `tolerance` | canvas   | How far next to a shape a click is still on it, in pixels: `0` by default.                                                                         |
| `pane`      | both     | The pane, when it is not in a `<leaflet-pane>`.                                                                                                    |

- **What is in it:** shapes and [GeoJSON](#geojson), also in a [group](#groups). Other layers, such as markers, are as if they were next to it. Panes and controls cannot be in it.
- **On a canvas,** shapes have their events, popups and tooltips as with SVG. They have no element of their own in the page, so they cannot be reached with the keyboard.
- **CSS:** `leaflet-class-name` is the class of a shape's `<path>`, for your own CSS, such as an animation. It is for SVG, and does nothing on a canvas.
- **What is on top:** in one pane, SVG is above a canvas, so use panes for another order. Markers and SVG shapes that are under a shape on a canvas still get the clicks there.
- **To turn the shapes on and off,** put a group around the renderer or in it, since the renderer has no `hidden` and no `layer-name`.
- **`<leaflet-svg-renderer>`** is for SVG with another `padding`, or next to shapes on a canvas.

A change of an option replaces the renderer and the shapes in it. To draw all shapes of a map on a canvas, you can also set the property `renderer` of the map to a Leaflet `Canvas`. A shape with a `renderer` of its own is drawn by that one.

To draw things that are not elements, such as thousands of points, there is a [canvas for your own data](#a-canvas-for-your-own-data).

## GeoJSON

`<leaflet-geojson>` draws GeoJSON, which you set as `data`:

```html preview
<leaflet-map center="51.505, -0.09" zoom="13" style="height: 400px">
  <leaflet-pane name="base">
    <leaflet-tile-layer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution="&copy; OpenStreetMap contributors"
    ></leaflet-tile-layer>
  </leaflet-pane>
  <leaflet-pane name="places">
    <leaflet-geojson>
      <leaflet-popup></leaflet-popup>
    </leaflet-geojson>
  </leaflet-pane>
</leaflet-map>
```

```js preview
const places = document.querySelector("leaflet-geojson");
const feature = (name, color, type, coordinates) => ({
  type: "Feature",
  properties: { name, color },
  geometry: { type, coordinates },
});

places.leafletStyle = ({ properties }) => ({ color: properties.color });
places.data = [
  feature("St Paul's", "", "Point", [-0.0984, 51.5138]),
  feature("A walk", "#c2255c", "LineString", [
    [-0.0984, 51.5138],
    [-0.0985, 51.5095],
    [-0.0994, 51.5081],
  ]),
  feature("Southwark Park", "#2f9e44", "Polygon", [
    [
      [-0.0575, 51.4955],
      [-0.0515, 51.4965],
      [-0.0525, 51.4915],
      [-0.0565, 51.491],
      [-0.0575, 51.4955],
    ],
  ]),
];
places.querySelector("leaflet-popup").contentOf = ({ feature }) => feature.properties.name;
```

New `data` replaces the features at once, and keeps the Leaflet object. So you can move the map to them right after it:

```js
places.data = await (await fetch("places.geojson")).json();
map.leaflet.fitBounds(places.leaflet.getBounds());
```

After changing something inside of the data, set it again. In HTML, `data` is an attribute with JSON.

**Style:** `leafletStyle` has the [options of lines and areas](https://leafletjs.com/reference.html), or is a function that gives them for a feature. It changes the existing features. As an attribute, it is JSON: `leaflet-style='{"color": "red"}'`.

**Functions:** these are properties only. After a change, the data is read again, once for all changes of a task:

| Property                               | What it does                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| `pointToLayer(feature, latlng)`        | Gives the layer for a point, such as a `CircleMarker`. The default is a marker. |
| `filter(feature)`                      | Says whether to draw a feature.                                                 |
| `coordsToLatLng(coords)`               | Gives the place for coordinates that are not in degrees.                        |
| `leafletOnEachFeature(feature, layer)` | Is called with each feature and its layer. It is `onEachFeature` of Leaflet.    |

Everything is drawn in the pane of the element, also markers. A layer of `pointToLayer` with a `pane` of its own is in that one.

**Clicks:** the events are those of a [feature group](#groups). The `layer` has the `feature`:

```js
places.addEventListener("click", ({ layer }) => console.log(layer.feature.properties));
```

**Popups and tooltips:** one in the element is for all features. `contentOf` gives its content for the layer that it opens on, and works in a `<leaflet-feature-group>` too. A string is shown as text, and not as HTML. Return a node for more than text:

```js
tooltip.contentOf = ({ feature }) => {
  const name = document.createElement("b");
  name.textContent = feature.properties.name;
  return name;
};
```

The element has no other layers in it. To keep some together with the data, put them all in a group.

## Hidden layers

Set `hidden`, the attribute that all HTML elements have, to take a layer or a group off the map. The element keeps its Leaflet object and its options, which can still change:

```html
<leaflet-marker id="office" latlng="51.5, -0.09" hidden></leaflet-marker>
```

```js
office.hidden = false; // shows it
```

A hidden layer gets no clicks, and a hidden tile layer loads no tiles. A popup or permanent tooltip that is `open` in it opens when the layer is shown.

**Base layers:** of all layers with `base-layer`, the map shows only one at a time. That is the first one without `hidden`, and the others get `hidden`. To switch to another, remove its `hidden`:

```html
<leaflet-tile-layer id="streets" base-layer url="…"></leaflet-tile-layer>
<leaflet-tile-layer id="satellite" base-layer url="…"></leaflet-tile-layer>
```

```js
satellite.hidden = false; // hides the streets
```

## Controls

Put the elements for controls directly in the map, beside its panes. `position` is the corner that a control is in: `topleft`, `topright`, `bottomleft` or `bottomright`.

```html preview
<leaflet-map center="51.505, -0.09" zoom="13" style="height: 400px">
  <leaflet-pane name="base">
    <leaflet-tile-layer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution="&copy; OpenStreetMap contributors"
    ></leaflet-tile-layer>
  </leaflet-pane>

  <leaflet-zoom-control position="topright"></leaflet-zoom-control>
  <leaflet-fullscreen-control position="topright"></leaflet-fullscreen-control>
  <leaflet-scale-control imperial="false"></leaflet-scale-control>
  <leaflet-control position="topleft">
    <button type="button" id="home" style="padding: 4px 8px; background: white; color: black">
      Back to London
    </button>
  </leaflet-control>
</leaflet-map>
```

```js preview
const map = document.querySelector("leaflet-map");

document.querySelector("#home").addEventListener("click", () => {
  map.center = [51.505, -0.09];
  map.zoom = 13;
});
```

| Element                         | Corner by default | Options besides `position`                                                                                                         |
| ------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `<leaflet-control>`             | `topright`        | none: its children are the control                                                                                                 |
| `<leaflet-scale-control>`       | `bottomleft`      | `max-width`, `metric`, `imperial`, `update-when-idle`                                                                              |
| `<leaflet-zoom-control>`        | `topleft`         | `zoom-in-text`, `zoom-in-title`, `zoom-out-text`, `zoom-out-title`                                                                 |
| `<leaflet-attribution-control>` | `bottomright`     | `leaflet-prefix`: HTML before the attributions, or `false` for none                                                                |
| `<leaflet-fullscreen-control>`  | `topleft`         | `enter-text`, `enter-title`, `exit-text`, `exit-title`, `pseudo`, and the property `container`                                     |
| `<leaflet-layers-control>`      | `topright`        | `collapsed`, `collapse-delay`, `leaflet-title`, `auto-z-index`, `hide-single-base`, `sort-layers`, and the property `sortFunction` |

Controls in the same corner have the order of their elements. It goes from top to bottom in the top corners. In the bottom corners it goes from bottom to top, as in Leaflet, so the first control is the lowest.

**Zoom and attribution:** a map has these two controls on its own. An element for one takes its place, whatever `zoom-control` and `attribution-control` of the map are. Without the element, the map has its own control again, unless the attribute is `false`.

**HTML of your own:** the children of `<leaflet-control>` are shown on the map, and can be changed in the same ways as [those of a popup](#popups-and-tooltips). They have no style of their own, so give them a background if they need one. Clicks, double clicks, drags and the wheel in the control do not reach the map. Listen to events on the children: they are not inside the element while they are on the map, so it does not get their events.

**Fullscreen:** the Leaflet map fires `enterfullscreen` and `exitfullscreen`. With `pseudo`, the map fills the window instead of the screen. Set `container` to show more than the map, such as an element that has a sidebar too.

### Layers control

With `<leaflet-layers-control>`, users turn layers on and off. It lists the layers and groups that have a `layer-name`, in any pane. Those with `base-layer` are at the top, and users choose one of them:

```html preview
<leaflet-map center="51.505, -0.09" zoom="13" style="height: 400px">
  <leaflet-layers-control collapsed="false"></leaflet-layers-control>

  <leaflet-pane name="base">
    <leaflet-tile-layer
      layer-name="Streets"
      base-layer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution="&copy; OpenStreetMap contributors"
    ></leaflet-tile-layer>
    <leaflet-tile-layer
      layer-name="Terrain"
      base-layer
      url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
      attribution="&copy; OpenStreetMap contributors, &copy; OpenTopoMap (CC-BY-SA)"
    ></leaflet-tile-layer>
  </leaflet-pane>

  <leaflet-pane name="places">
    <leaflet-marker layer-name="St Paul's" latlng="51.5138, -0.0984"></leaflet-marker>
    <leaflet-feature-group layer-name="Parks" hidden>
      <leaflet-circle latlng="51.494, -0.0545" radius="300" color="#2f9e44"></leaflet-circle>
      <leaflet-circle latlng="51.5073, -0.1657" radius="700" color="#2f9e44"></leaflet-circle>
    </leaflet-feature-group>
  </leaflet-pane>
</leaflet-map>
```

- **State:** turning a layer off sets [`hidden`](#hidden-layers) of its element, and turning it on removes it. So a layer stays off when one of its options changes, and setting `hidden` changes the control. To know what users turn on and off, watch the attribute, or listen to `overlayadd`, `overlayremove` and `baselayerchange` of the Leaflet map.
- **Names:** these are text, and not HTML as in Leaflet. The list has the order of the page, unless you set `sort-layers`. It sorts by name, or as `sortFunction(layerA, layerB, nameA, nameB)` says. The events of the Leaflet map have the name as HTML.
- **Groups:** a group is one line in the list. Layers in it can have a `layer-name` too, and come and go with the group.
- **Order on the map:** tile layers and images in the list, and in its groups, get a z-index in the order of the page, so that they keep it when they are turned on again. A layer with a `z-index` keeps its own, and with `auto-z-index="false"` all do. Markers and shapes go on top of the others in their pane when they are turned on, as in Leaflet. Put them in panes of their own to keep their order.

### Controls of your own

For a control that is a class of its own, extend `ControlElement`:

```ts
import { ControlElement } from "@mapez/leaflet-wc";
import { Control, type ControlOptions } from "leaflet";

class Compass extends Control {
  override onAdd(): HTMLElement {
    const element = document.createElement("div");
    element.textContent = "N ↑";
    return element;
  }
}

class CompassElement extends ControlElement<Compass> {
  protected override createControl(): Compass {
    return new Compass(this.leafletOptions<ControlOptions>());
  }
}
customElements.define("my-compass", CompassElement);
```

## Layers drawn in a web worker

`<leaflet-wms-worker-layer>` shows what [`@map-worker/wms`](https://github.com/jjwtay/map-worker/tree/main/packages/wms) draws in a web worker, tile by tile, so that heavy layers don't block the page. It needs `@map-worker/core` and `@map-worker/wms`, version 0.9 or later, which are only for this element:

```sh
npm install @map-worker/core @map-worker/wms
```

Give it the client of your worker as the property `client`, and the names of the layers:

```ts
import { MapWorker } from "@map-worker/core";
import { wms } from "@map-worker/wms";

const worker = new MapWorker();
const reports = await worker.addPlugin({ url: "/plugins/reports.js" });
const client = await worker.addProtocol(wms());
await client.addLayers(reports);

const layer = document.createElement("leaflet-wms-worker-layer");
layer.layers = "reports";
layer.client = client;
document.querySelector("leaflet-pane").append(layer);
```

- **Updates:** when the worker says that images are outdated, the tiles in that area are drawn again. They show the old image until then.
- **Errors:** a tile that cannot be drawn is the event `tileerror` of the element's Leaflet layer, as for other tiles.
- **Sharing:** several elements can have the same client. Removing an element does not close the worker.
- **Other clients:** the types of this package do not need `@map-worker/wms`, so an app without it compiles. Any object with the `getMap` and `on` of `WMSWorkerLayerClient` can be the client, and with `getFeatureInfo` it answers clicks too.
- **Clicks:** with a listener, the element asks the worker what is there, see [Clicks on WMS layers](#clicks-on-wms-layers). To ask in another format, `layer.mapAt(latlng)` has the options of `client.getFeatureInfo` but for `infoFormat`.

### With WMTS

`<leaflet-wmts-worker-layer>` does the same with [`@map-worker/wmts`](https://github.com/jjwtay/map-worker/tree/main/packages/wmts), version 0.20 or later. That one draws whole tiles of a grid, which it can keep and draw ahead of time:

```ts
import { wmts } from "@map-worker/wmts";

const client = await worker.addProtocol(wmts());
await client.addLayers(reports);

const layer = document.createElement("leaflet-wmts-worker-layer");
layer.layers = "reports";
layer.client = client;
```

For a map in web mercator, that is all. If you gave `addLayers` other `grids`, set the one to show as the property `grid`. The element finds the levels that fit to the zooms of the map, and the size of the tiles:

```ts
await client.addLayers(reports, { grids: [dutchGrid] });
layer.grid = dutchGrid;
```

If the grid does not fit to the map, the error is in the console, and says what does. The attribute `grid` has just the name of one, which is enough when the first level of the grid is zoom 0 of the map. Set `tile-size` too, if it is not 256. In web mercator, larger tiles are right with `tile-size` alone.

## Clicks on tile layers

Tiles are images, so Leaflet does not know what is on them. Often a server does. [WMS layers](#clicks-on-wms-layers), [WMTS layers](#clicks-on-wmts-layers) and ArcGIS layers, for [maps](#map-services-of-arcgis) and [images](#image-services-of-arcgis), ask theirs by themselves, and the one for [features](#feature-layers-of-arcgis) needs no question. Give any other tile layer a `hitTest` that asks it, and listen to the element as to any other:

```js
const layer = document.querySelector("#parcels");

layer.hitTest = async (point, { latlng, signal }) => {
  const response = await fetch(`/parcels?lat=${latlng.lat}&lng=${latlng.lng}`, { signal });
  const parcels = await response.json();
  return parcels.length > 0 && parcels;
};

layer.addEventListener("click", (event) => console.log(event.hit));
```

- **The hit** is what `hitTest` gives. `undefined`, `null` and `false` are no hit. All else is one, also an empty list.
- **The server is asked** only when the element has a listener for the event, and when no layer above has a hit.
- **The topmost layer with a hit gets the event,** and the layers below and the map do not. The order is that of the panes, and it is the same for canvas layers, markers and [layers of your own](#layers-of-your-own-that-share-clicks).
- **`bubbling-pointer-events`** tells all layers with a hit instead. Set it on each layer whose events should go on. The layers below and the map then do not wait for its server, so they can get the event first. `event.passOn()` does it for one event, after the wait.
- **A slow server** holds back the layers below for `yield-after` milliseconds, by default 500. After `give-up-after`, by default 1000, the layer has no hit and the `signal` is aborted.
- **Only `click` and `contextmenu` can wait.** For the other events, such as `pointerover`, `hitTest` has to answer at once.

A `<leaflet-popup>` in the layer opens where the click was. For a layer with a `hitTest` of its own, extend the class, as in `class ParcelLayer extends TileLayerElement<Parcel>`.

### Ask only where something is drawn

With many layers on a map, most clicks are on nothing for most of them. `drawn-within` looks at the pixels of the layer first, and asks only where there is something within that many pixels of the event:

```html
<leaflet-wms-tile-layer
  url="https://ows.example/wms"
  layers="rivers"
  format="image/png"
  transparent
  drawn-within="4"
></leaflet-wms-tile-layer>
```

Where the layer is transparent, there is no request, and the layers below do not wait. Where it has something, the pointer is a hand, if the element has a listener for `click`. That needs no answer of a server either.

It works for all tile layers, those of WMS, of WMTS and of a worker, and the ArcGIS layers for [maps](#map-services-of-arcgis) and [images](#image-services-of-arcgis), with the server or with a `hitTest` of your own. By default, a layer is asked everywhere. The [feature layer](#feature-layers-of-arcgis) does not need it: it knows what is where.

- **The images need to be transparent** where there is nothing, such as PNG with `transparent` for a WMS. A JPEG has something everywhere.
- **Areas without a fill are empty inside,** as they are on the screen. A click in the middle of one is no hit then, also when the server has it. Leave `drawn-within` out for such layers.
- **The distance** is for thin lines and small points. For a map service of ArcGIS, take at least its `tolerance`, which is 3 by default.
- **The server has to allow other origins to read its images.** The element loads them as with `cross-origin`, unless you set that. If the server does not allow it, the images load as before, the layer is asked everywhere, and there is no hand.
- **Images that are not loaded yet** have nothing.
- **A cursor of your own** on the map, as `map.getContainer().style.cursor`, stays.

## Clicks on WMS layers

A WMS can say what is at a place. Listen to the element, and it asks the server, with GetFeatureInfo:

```js
const layer = document.querySelector("leaflet-wms-tile-layer");

layer.addEventListener("click", (event) => {
  for (const { layer: name, properties } of event.hit) {
    console.log(name, properties);
  }
});
```

The `hit` is a list of features. When there are none, the click goes on to the layers below, as it does for [all tile layers](#clicks-on-tile-layers). Each feature has the same form for every server, and for the [layers of a worker](#layers-drawn-in-a-web-worker) too:

| Property     | What it is                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `layer`      | The layer that it is of, as far as the answer says                                                                 |
| `id`         | Its id, if it has one                                                                                              |
| `properties` | What the server says about it, by name                                                                             |
| `source`     | The feature as the server gave it. Its geometry is there, often in the reference system of the map, not in degrees |

These options say what to ask for:

| Attribute       | Default                                                     |                                                           |
| --------------- | ----------------------------------------------------------- | --------------------------------------------------------- |
| `info-format`   | `application/json`, and for a worker `application/geo+json` | The format. Without a `readInfo`, it has to be GeoJSON    |
| `query-layers`  | All of `layers`, and for a worker those that can be queried | The layers to ask, separated by commas                    |
| `feature-count` | 10                                                          | How many features to give at most, for a worker per layer |

- **The server has to allow requests from other origins,** which images do not need. A request that fails is no hit, and the error is in the console, or goes to `onError` of [`interactionsOf`](#layers-of-your-own-that-share-clicks).
- **Only `click` and `contextmenu` ask,** and only when the element has a listener for it. The server is not asked while the pointer moves.
- **The question is about the tile that is shown,** so `params`, such as a time, go with it.
- **A slow server** needs a higher `give-up-after` than the default of 1000 milliseconds.
- **Many layers** need fewer requests with [`drawn-within`](#ask-only-where-something-is-drawn).

### Servers without GeoJSON

For GML, and the XML of ArcGIS Server, there is `readGml`. It is in a module of its own, since not every app needs the parser:

```js
import { readGml } from "@mapez/leaflet-wc/gml";

layer.infoFormat = "application/vnd.ogc.gml"; // one that the server has
layer.readInfo = readGml;
```

For any other format, `readInfo` is a function of your own. An empty list is no hit:

```js
layer.infoFormat = "text/plain";
layer.readInfo = (text) =>
  text.includes("no results") ? [] : [{ properties: { text }, source: text }];
```

Some versions of MapServer give broken JSON when several layers are asked at once, which is reported as an error. `version="1.3.0"` or GML can help there.

### Choose what is a hit

An image, such as of a radar, has a value at every pixel, so each click is a hit. If it is transparent where there is nothing, [`drawn-within`](#ask-only-where-something-is-drawn) leaves those places out. To leave features out, ask with `featuresAt` in a `hitTest` of your own:

```js
layer.hitTest = async (point, context) => {
  const features = await layer.featuresAt(context.latlng, context);
  const rain = features.filter(({ properties }) => properties.GRAY_INDEX > 0);
  return rain.length > 0 && rain;
};
```

`featuresAt(latlng)` works without a click too, such as in a listener of the map.

With a listener for other events too, such as `pointerover`, look at `context.type` first. Your `hitTest` is then called each time the pointer moves, and would send a request each time.

## Tiles of a WMTS server

`<leaflet-wmts-tile-layer>` shows a layer of a Web Map Tile Service. It is registered on its own, since what reads the description of a server would make each app larger:

```js
import "@mapez/leaflet-wc/define";
import "@mapez/leaflet-wc/define-wmts"; // or defineWMTSElement() of "@mapez/leaflet-wc/wmts"
```

Say where the server is, and which layer. The element reads the rest from the description that each WMTS has of itself: the addresses of the tiles, their zooms, the format and the area:

```html
<leaflet-wmts-tile-layer
  url="https://wmts.geo.admin.ch/EPSG/3857/1.0.0/WMTSCapabilities.xml"
  layer="ch.swisstopo.pixelkarte-farbe"
  attribution="© swisstopo"
></leaflet-wmts-tile-layer>
```

| Attribute     | Default                      |                                                                                                                 |
| ------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `url`         |                              | The address of the server, or that of its description, which often ends in `WMTSCapabilities.xml`               |
| `layer`       |                              | The name of the layer, which is its `ows:Identifier` in the description                                         |
| `layer-style` | That of the server           | The name of the style                                                                                           |
| `format`      | The first one of images      | The format, such as `image/png`                                                                                 |
| `dimensions`  | Those of the server          | Values such as a time, as a JSON object: `{"Time": "2026-01-01"}`                                               |
| `matrix-set`  | The one that fits to the map | The name of the grid of the tiles                                                                               |
| `params`      |                              | Other parameters of all requests, such as a key, as a JSON object. They are also in the addresses of the images |

The options of other tile layers work too, such as `opacity`, `min-zoom`, `max-native-zoom`, `bounds` and `detect-retina`. `tile-size`, `subdomains`, `tms`, `zoom-offset` and `zoom-reverse` do nothing, since the description has all of that.

- **The server has to allow other origins to read its description,** which images do not need. If it does not, put a copy of the description on your own server, and take its address as `url`.
- **The description is loaded once** for all layers of a server that are on the page. Some have several megabytes, and the page stands still for a moment while it is read: about half a second for the 6 MB of NASA.
- **Each layer has the zooms that the server says.** Above the last one, its tiles are scaled. Below the first one, there is nothing. They do not limit the zoom of the map.
- **Errors,** such as a layer that the server does not have, are in the console. To have them yourself, listen to `error` of the element's Leaflet layer, as in `layer.leaflet.on("error", ({ error }) => …)`.

### Maps in other reference systems

The tiles have to be in the reference system of the map, and at its zooms. Most servers have web mercator, which is that of a map unless you say another. For a national or polar grid, make a CRS from it with [`@mapez/leaflet-proj4`](https://jjwtay.github.io/MapEZ/packages/leaflet-proj4). If the zooms do not fit, the error says which `resolutions` and `origin` to take:

```js
import { createProj4CRS } from "@mapez/leaflet-proj4";

document.querySelector("leaflet-map").crs = createProj4CRS("EPSG:3413", {
  definition: "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs",
  bounds: [
    [-4194304, -4194304],
    [4194304, 4194304],
  ],
  resolutions: [8192, 4096, 2048, 1024, 512, 256],
  origin: [-4194304, 4194304],
});
```

### Clicks on WMTS layers

With a listener for `click` or `contextmenu`, the element asks the server what is there, with GetFeatureInfo. The `hit` is a list of features, in the same form as for [WMS layers](#clicks-on-wms-layers), and without any the click goes on to the layers below. `info-format`, `readInfo`, `featuresAt` and [`drawn-within`](#ask-only-where-something-is-drawn) work as there too. By default, the element asks for JSON if the server has it.

Many WMTS servers only have images, so their layers let clicks go on. Some of them have a WMS with the same layers, which can answer instead. Give its address as `wms-url`:

```html
<leaflet-wmts-tile-layer
  url="https://wmts.geo.admin.ch/EPSG/3857/1.0.0/WMTSCapabilities.xml"
  layer="ch.bafu.schutzgebiete-paerke_nationaler_bedeutung"
  wms-url="https://wms.geo.admin.ch/"
></leaflet-wmts-tile-layer>
```

It asks for the same name as `layer`, unless `query-layers` has others, and for `feature-count` features at most, by default 10.

## Map services of ArcGIS

`<leaflet-arcgis-map-layer>` shows a map service of ArcGIS Server or ArcGIS Online. Its address ends in `/MapServer`:

```html
<leaflet-arcgis-map-layer
  url="https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer"
  layers="WatchesWarnings"
  opacity="0.7"
></leaflet-arcgis-map-layer>
```

The element first asks the service what it has, and then shows it in the way that suits it:

- **Ready-made tiles,** if the service has some that fit to the map. Beyond their last zoom they are scaled up.
- **One image of all that the map shows** otherwise. It is asked for each time that the map has moved, and the old one stays at its place until then. There are no tiles, so no label is cut off or there twice.

The attribution is that of the service, unless you set one. Add the element to any map whose `crs` has an EPSG code.

| Attribute              | Default |                                                                                                                                                 |
| ---------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `layers`               |         | The layers of the service to show, by id or name, separated by commas. A group shows all that is in it. By default, the service decides         |
| `format`               | `png32` | The format of images                                                                                                                            |
| `transparent`          | `true`  | Whether images let through what is below                                                                                                        |
| `params`               |         | Other parameters for images and clicks, as a JSON object, such as `{"time": "1735689600000", "layerDefs": "0:POP>5000"}`                        |
| `opacity`, `z-index`   | 1, 1    | As for tiles                                                                                                                                    |
| `drawn-within`         |         | Asks [only where something is drawn](#ask-only-where-something-is-drawn), within this distance in pixels. Loads the layer again when it changes |
| `min-zoom`, `max-zoom` |         | The zooms that the layer is shown at. They do not limit the zoom of the map                                                                     |

Tiles have all layers in them, so with `layers` or `params` the element asks for images.

### Clicks on ArcGIS layers

Listen to the element, and it asks the service what is there:

```js
const layer = document.querySelector("leaflet-arcgis-map-layer");

layer.addEventListener("click", (event) => {
  for (const { layer: name, id, properties } of event.hit) {
    console.log(name, id, properties);
  }
});
```

The `hit` is a list of features, the topmost first, in the same form as for [WMS layers](#clicks-on-wms-layers). When there are none, the click goes on to the layers below. `featuresAt(latlng)` and a [`hitTest` of your own](#choose-what-is-a-hit) work as they do there.

| Attribute      | Default   |                                                                                                                                                        |
| -------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `query-layers` | `visible` | Which layers to ask: those that are shown, the `top` one of them that has something there, or a list of ids or names, which are asked also when hidden |
| `tolerance`    | 3         | How close a click has to be to a feature, in pixels                                                                                                    |

- **A service that cannot be asked** lets each click through. So does a layer that is not shown at the zoom, or that is not loaded yet.
- **`properties`** has the names of the fields, and not their aliases, unless the server is an old one.
- **The server has to allow requests from other origins,** as ArcGIS does by default.
- **A service that needs a login** is shown after a [login](#logins-for-arcgis-servers).
- **Errors** are in the console. To show them, listen to the Leaflet layer: `layer.leaflet.on("error", ({ error }) => …)`. Those of a click go to `onError` of [`interactionsOf`](#layers-of-your-own-that-share-clicks) instead.

## Image services of ArcGIS

`<leaflet-arcgis-image-layer>` shows an image service, such as for heights, satellite images or land cover. Its address ends in `/ImageServer`:

```html
<leaflet-arcgis-image-layer
  url="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
  raster-function="Hillshade Elevation Tinted"
></leaflet-arcgis-image-layer>
```

Like the [map layer](#map-services-of-arcgis), it shows the ready-made tiles of the service or one image of all that the map shows. It has the same `params`, `opacity`, `z-index`, `drawn-within`, `min-zoom` and `max-zoom`. The `format` is `jpgpng` by default: small files where the image covers all, and clear where there is no data. Take `png32` for sharp edges, such as of land cover.

| Attribute               |                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `raster-function`       | How the server makes an image of the data: the name of a function, or a rule with arguments as JSON. By default, the service decides |
| `bands`                 | The bands that are red, green and blue in the image, by name or by number from 0, such as `3,2,1`                                    |
| `query-raster-function` | The function for the value of a click. By default, there is none, and the value is that of the data                                  |

The page of the service, at its `url`, lists its functions and bands. ArcGIS has functions of its own too, such as `{"rasterFunction": "Hillshade", "rasterFunctionArguments": {"Azimuth": 315}}`. Without a function, data such as heights can be little more than one gray area.

### Clicks on images

Listen to the element, and it asks the service for the pixel there:

```js
const heights = document.querySelector("leaflet-arcgis-image-layer");

heights.addEventListener("click", (event) => {
  console.log(`${event.hit.value} m`);
});
```

| Property | What it is                                                                             |
| -------- | -------------------------------------------------------------------------------------- |
| `value`  | The value of the first band                                                            |
| `values` | The value of each band, in the order of the service. `NaN` for one that has none there |
| `source` | The answer of the server                                                               |

- **Where there is no data,** the click goes on to the layers below.
- **The value is that of the data,** such as meters, whatever the image shows. For something else, such as the slope in degrees, set `query-raster-function`.
- **It is as exact as the image.** From afar, a pixel covers a large area, and the server gives one value for it.
- **Without a click,** `await layer.valueAt(latlng)` gives the same.
- **To choose what is a hit,** use `valueAt` in a [`hitTest` of your own](#choose-what-is-a-hit).

Errors go where [those of the map layer](#clicks-on-arcgis-layers) go.

## Feature layers of ArcGIS

`<leaflet-arcgis-feature-layer>` loads the points, lines or areas of a layer, and draws them in the browser. Its address ends in the number of the layer, in a feature service or a map service:

```html
<leaflet-arcgis-feature-layer
  url="https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Counties_Generalized_Boundaries/FeatureServer/0"
  where="POPULATION > 100000"
  fields="NAME, POPULATION"
></leaflet-arcgis-feature-layer>
```

Take it rather than the [map layer](#map-services-of-arcgis) when you want to choose how things look, or to react to the pointer at once. Take the map layer for very many features, or for labels.

It loads what the map shows, one part after the other, and keeps it. Shapes come with the details that can be seen at the zoom, and again with more when the map zooms in. Until they are there, it shows what it has.

| Attribute               | Default |                                                                                                                                                                |
| ----------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `where`                 |         | Which features to show, as a condition of SQL. By default, all of them                                                                                         |
| `fields`                |         | The fields that features have as `properties`, separated by commas. Fewer load faster. By default, all of them                                                 |
| `max-features`          | 5000    | How many features to load at most for a part of the map, which is 256 to 512 pixels wide. With more, some are missing, and the layer has an error that says so |
| `tolerance`             | 3       | How close the pointer has to be to a point or a line, in pixels                                                                                                |
| `params`                |         | Other parameters for the service, as a JSON object, such as `{"time": "1735689600000"}`                                                                        |
| `opacity`               | 1       | As for tiles                                                                                                                                                   |
| `min-zoom`, `max-zoom`  |         | The zooms that the layer is shown at. Without them, the service decides                                                                                        |
| `padding`, `continuous` | 0.1     | As for a [canvas](#a-canvas-for-your-own-data)                                                                                                                 |

### How features look

They look as the service says: a symbol for all, for each value or for each range, with colors, outlines, dashes, markers and pictures, and sizes, colors and angles that depend on a number. Labels are not shown. What cannot be drawn in the same way has a simpler form, so that no feature is missing: a hatched area has a light color, and a heat map has plain points.

To choose yourself, set `styleOf`. It gets each feature along with the style of the service, and gives a style, or `undefined` to leave the feature out:

```js
const counties = document.querySelector("leaflet-arcgis-feature-layer");

counties.styleOf = ({ properties }, style) => ({
  ...style,
  fill: properties.POPULATION > 1_000_000 ? "#d7301f" : "#fdcc8a",
});
```

It is called for each feature in each drawing, so keep it short. Set it again when something else has changed that it depends on. [`@mapez/feature-canvas`](https://jjwtay.github.io/MapEZ/packages/feature-canvas#styles) lists all that a style can have.

### Events of features

The layer knows what is under the pointer without a question to the server. So it has all [events](#layers-of-your-own-that-share-clicks) at once, also `pointermove` and `dblclick`:

```js
counties.addEventListener("click", (event) => {
  const [topmost] = event.hit;
  console.log(topmost.properties.NAME, topmost.geometry);
});
counties.addEventListener("pointermove", (event) => showName(event.hit[0].properties.NAME));
counties.addEventListener("pointerout", () => hideName());
```

The `hit` is a list of features, the topmost first, as for [clicks on the other ArcGIS layers](#clicks-on-arcgis-layers), with a `geometry` in degrees like that of GeoJSON. Where there is none, the event goes on to the layers below. The pointer is a hand over features when the element has a listener for `click`.

- **`featuresAt(latlng)`** gives the features at a place, at once.
- **`refresh()`** loads all again, such as after a change on the server.
- **The geometry is that of the drawing,** without the details that cannot be seen. For an exact one, ask the service for it with the `id`.
- **A service that needs a login** is shown after a [login](#logins-for-arcgis-servers), and **errors** go where [those of the map layer](#clicks-on-arcgis-layers) go.

## Logins for ArcGIS servers

Some services are only for users who log in. Their layers show nothing until then, let clicks through, and leave the rest of the map alone. Each of them dispatches the event `leaflet-login-needed`, which bubbles, so one listener on the map is enough. Your app decides what to do: show its login form, show a button, or nothing at all.

```js
import { logIn, logOut } from "@mapez/leaflet-wc";

const map = document.querySelector("leaflet-map");
const form = document.querySelector("#login");

map.addEventListener("leaflet-login-needed", (event) => {
  event.preventDefault(); // we take care of it, so it is no error
  form.server.value = event.detail.server;
  form.hidden = false;
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await logIn(form.server.value, {
      username: form.username.value,
      password: form.password.value,
    });
    form.hidden = true;
  } catch (error) {
    form.querySelector("output").textContent = error.message; // such as a wrong password
  } finally {
    form.password.value = "";
  }
});
```

`logIn` is for a server, and not for one layer. All layers on it load again, in every map of the page, and those that you add later have the login from the start. You can call it at any time, also before there is a layer. `logOut(server)` ends the login, and what the layers show goes away.

| Login                             | For                                                                                                                                                                                                            |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ username, password, minutes }` | The users of the server. It is exchanged for a token if the server has those, and then the password is forgotten. `minutes` is how long it should last; the server decides without it, and is often at an hour |
| `{ token }`                       | A token that you have, or a function that gives one, also as a promise. The function is called again when the server does not accept the token any more, so that the user notices nothing                      |
| `{ credentials: "include" }`      | What the browser has for the server, such as a cookie or the login of Windows                                                                                                                                  |

The `detail` of the event has the `server`, to give to `logIn`, and the `reason`:

| Reason    |                                                                                     |
| --------- | ----------------------------------------------------------------------------------- |
| `missing` | There is no login for the server yet                                                |
| `ended`   | The server does not accept the login, or not any more, such as after an hour        |
| `denied`  | The user is logged in, but may not see this layer. Another user might be allowed to |

- **Each layer tells it once,** and not for each time that the map moves. `layer.loginNeeded` has the same later.
- **Without `preventDefault()`** it is an error of the layer as well, which is in the console by default.
- **For one service only,** give its address to `logIn` in place of that of the server. The login that is nearest to a service counts.
- **Nothing is stored.** A login is in the memory of the page until that is closed. It is never in an event, a message or the page itself. It only goes to its own server, and a password also to the address where that server gives tokens.
- **A server without tokens** gets the username and the password with each request. It has to allow the header `Authorization` from other origins. Use only addresses with `https://`.
- **A server can hide that it needs a login.** If other origins may not read its refusal, the browser only knows that the request has failed. There is no event then, but an error of the layer. Call `logIn` by yourself, such as from a button.
- **With a content security policy,** allow `blob:` for images. The tiles of a server with a login need it.
- **Other layers,** such as those of WMS, do not use these logins.

## A canvas for your own data

`<leaflet-canvas-layer>` is one canvas that covers all of the map, for data that is too much for markers and shapes. Give it a `draw`, and a `hitTest` if it should get clicks:

```html preview
<leaflet-map center="30, 10" zoom="3" style="height: 400px">
  <leaflet-pane name="base">
    <leaflet-tile-layer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      max-zoom="19"
      attribution="&copy; OpenStreetMap contributors"
    ></leaflet-tile-layer>
  </leaflet-pane>
  <leaflet-pane name="stations">
    <leaflet-canvas-layer>
      <leaflet-popup></leaflet-popup>
    </leaflet-canvas-layer>
  </leaflet-pane>
</leaflet-map>
```

```js preview
const layer = document.querySelector("leaflet-canvas-layer");
const popup = layer.querySelector("leaflet-popup");

const stations = Array.from({ length: 20_000 }, (_, id) => ({
  name: `Station ${id}`,
  latlng: [Math.random() * 140 - 65, Math.random() * 360 - 180],
}));
let drawn = [];

layer.draw = (context, view) => {
  drawn = stations
    .filter(({ latlng }) => view.bounds.contains(latlng))
    .map((station) => ({ station, point: view.toPoint(station.latlng) }));
  context.fillStyle = "crimson";
  for (const { point } of drawn) {
    context.fillRect(point.x - 2, point.y - 2, 4, 4);
  }
};

layer.hitTest = (point) => drawn.findLast((one) => one.point.distanceTo(point) < 5)?.station;

layer.addEventListener("click", (event) => {
  popup.textContent = event.hit.name;
});
```

- **Pixels** are those of the map's container, in `draw` and in `hitTest` alike. So what you draw at a point is at that point in `hitTest`, also while the map moves. The canvas is sharp on dense screens without scaling anything yourself.
- **`draw`** gets an empty canvas and the view: `toPoint(latlng)`, the `bounds` and `area` that the canvas covers, the `zoom`, the `map`, and the `origin` and `pixelRatio` for doing the math yourself.
- **It draws again** after the map has moved, zoomed or changed its size. Call `redraw()` when your data has changed. It draws once in the next frame, however often you call it.
- **While the map moves,** the last drawing moves along. `padding` is how far the canvas goes on beyond the edges of the map, by default `0.1` of its size. With `continuous` it draws in each frame of a drag, so `draw` has to be fast.
- **`hitTest`** gives what is at a pixel, and that is the `hit` of the event. `undefined`, `null` and `false` are no hit. It is asked only for events that the element has a listener for.
- **A hit ends the event:** the layers below and the map do not get it. `event.passOn()` lets it go on. With `bubbling-pointer-events` all events do, as with [tile layers](#clicks-on-tile-layers). The order is that of the panes. The layer shares it with markers, and with [layers of your own](#layers-of-your-own-that-share-clicks).
- **A server** can answer too: `hitTest` can give a promise for `click` and `contextmenu`. `yield-after` and `give-up-after` are the times of [layers that ask a server](#layers-that-ask-a-server).

For a layer that has its own data, extend the class:

```ts
import { CanvasLayerElement, type CanvasLayerView } from "@mapez/leaflet-wc";
import type { Point } from "leaflet";

class AircraftLayer extends CanvasLayerElement<Aircraft> {
  #aircraft: readonly Aircraft[] = [];
  #points: readonly Point[] = [];

  set aircraft(aircraft: readonly Aircraft[]) {
    this.#aircraft = aircraft;
    this.redraw();
  }

  override draw(context: CanvasRenderingContext2D, view: CanvasLayerView) {
    this.#points = this.#aircraft.map(({ latlng }) => view.toPoint(latlng));
    for (const { x, y } of this.#points) {
      context.fillRect(x - 3, y - 3, 6, 6);
    }
  }

  override hitTest(point: Point) {
    return this.#aircraft[this.#points.findLastIndex((at) => at.distanceTo(point) < 6)];
  }
}

customElements.define("aircraft-layer", AircraftLayer);
```

`<aircraft-layer>` then goes in a pane like any other layer, also later in a map that is already there. `event.hit` is an `Aircraft`.

## Layers of your own that share clicks

Leaflet gives a click to its own markers and shapes in their order. A canvas of your own that covers all of the map has no place in that order: with `map.on("click")` in each layer, all of them get every click. The registry in `@mapez/leaflet-wc/interactions` gives an event to the topmost layer that has something there, and to no other. It is for any Leaflet 2 map, with or without the elements, and does nothing until you add a layer. [Tile layers](#clicks-on-tile-layers) and [canvas layers](#a-canvas-for-your-own-data) with a `hitTest` are in it by themselves.

```js
import { interactionsOf } from "@mapez/leaflet-wc/interactions";

const registration = interactionsOf(map).add({
  element: canvas,
  hitTest: (point) => aircraft.find((one) => one.isAt(point)),
  on: {
    click: (event) => map.openPopup(event.hit.name, event.latlng),
  },
});

// When the layer leaves the map:
registration.remove();
```

- **The order** is that of the page: the z-index of the panes, and then the order in them. Markers and SVG shapes have their place in it too. Shapes on Leaflet's own canvas do not: they come after your layers. Controls and popups always come first.
- **`hitTest`** says what the layer has at a place, in pixels of the map's container. `undefined`, `null` and `false` are no hit. All else is one, also an empty list.
- **A hit ends the event.** The layers below are not told, and neither is Leaflet, so an open popup stays open. `event.passOn()` lets it go on. Without a hit, all is as without the registry.
- **`passesOn: true`** lets all events of a layer go on, so that each layer with a hit is told. The layers below and Leaflet then do not wait for it.
- **Layers join and leave at any time,** such as from modules that you load with `import()`. A map has one registry, also when each module brings its own copy of this library.
- **The canvas** should have `pointer-events: none`, which Leaflet's stylesheet gives each canvas that is directly in a pane. Otherwise markers below it get no clicks.

The events are `click`, `dblclick`, `contextmenu`, `pointerdown`, `pointerup`, `pointerover`, `pointermove` and `pointerout`. A layer is asked only for those that it has a handler for:

- **Dragging the map** works from a hit too, since taking clicks does not take presses. With `pointerdown`, a layer does take them. It then gets each `pointermove` until `pointerup`, such as to drag something of its own.
- **Hover:** a layer gets `pointerout` when the pointer leaves the hit, or when a layer above takes over. `hitTest` runs with each move of the pointer, so make it fast for a lot of data, such as with a spatial index.

### Layers that ask a server

For `click` and `contextmenu`, `hitTest` can give a promise. [WMS layers](#clicks-on-wms-layers) and [ArcGIS layers](#map-services-of-arcgis) do that by themselves. For a layer of your own:

```js
interactionsOf(map, { onWaiting: (waiting) => (spinner.hidden = !waiting) });

interactionsOf(map).add({
  element: canvas,
  yieldAfter: 800,
  hitTest: async (point, { latlng, signal }) => {
    const features = await askYourServer(latlng, signal);
    return features.length > 0 && features;
  },
  on: { click: (event) => show(event.hit) },
});
```

All layers down to the first hit are asked at once, and the order still decides. So layers below a slow one can be asked and then not get the event.

| Option        | Default | After that many milliseconds without an answer                                      |
| ------------- | ------- | ----------------------------------------------------------------------------------- |
| `yieldAfter`  | 500     | A layer below with a hit gets the event. If there is none, the slow layer still can |
| `giveUpAfter` | 1000    | The layer has no hit, and its `signal` is aborted                                   |
| `onWaiting`   |         | Called with `true` when an event starts to wait, and with `false` when it ends      |
| `onError`     | console | Called with errors of `hitTest` and of handlers. A failed `hitTest` is no hit       |

`yieldAfter` and `giveUpAfter` can be set for the map, as the second argument of `interactionsOf`, and for each layer. `Infinity` is without a limit.

The rules themselves are in [`@mapez/interactions`](https://jjwtay.github.io/MapEZ/packages/interactions), which works with other map libraries too.

- **`isDrawnAt(point, position)`** can say at once whether the layer has drawn something at a place. Where it gives `false`, the server is not asked, and the layers below do not wait. Where it gives `true`, the pointer is a hand if the layer takes `click`. It is called each time the pointer moves, so it has to be fast. The elements have [`drawn-within`](#ask-only-where-something-is-drawn) for it.
- A new click ends the wait for the one before it. So does a double click, so that it still zooms.
- When no layer has a hit, Leaflet gets the event after the wait. It does not when the map has moved meanwhile, since the place is another one then.
- The browser's own menu does not open while a layer is asked for a `contextmenu`, because it cannot wait.

## Video and SVG overlays

`<leaflet-svg-overlay>` shows its child `<svg>`. `<leaflet-video-overlay>` takes a `url`, or a child `<video>` with `<source>` children for several formats:

```html
<leaflet-video-overlay bounds="13, -130, 32, -100" autoplay muted loop>
  <video>
    <source src="storm.webm" type="video/webm" />
    <source src="storm.mp4" type="video/mp4" />
  </video>
</leaflet-video-overlay>
```

The video options the element has (`autoplay`, `controls`, `loop`, `muted`, `plays-inline`, `keep-aspect-ratio`) apply to a child `<video>`; those it doesn't have leave the video's own attributes. Browsers only autoplay muted video. Removing the overlay puts the child back.

## Demo

The `demo/` folder holds a page that uses almost every element: base tiles, a NASA GIBS WMS layer, image, video and SVG overlays, a marker, each vector shape, GeoJSON, a group, and popups and tooltips, in six panes, with a few controls. Its side panel changes their options, reorders the panes, and logs each Leaflet object the elements create, so you can see which changes update in place and which replace an object. Run it from this package's folder:

```sh
npm run demo
```

or from the repository root with `npm run demo -w @mapez/leaflet-wc`. `npm run demo:build` builds it into `demo/dist`. It loads tiles and imagery from OpenStreetMap, OpenTopoMap, NASA GIBS and Mapbox, so it needs a network connection.

A second page, `wms.html`, browses a Web Map Service. It lists the layers of a server, draws one with `<leaflet-wms-tile-layer>`, and shows what is at a click. [wms-ts](https://github.com/jjwtay/wms-ts) reads the server and builds the requests; it is a dependency of the demo only. The server has to allow requests from other origins, support WMS 1.3.0, and give feature info in GML.
