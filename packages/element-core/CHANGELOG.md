# @mapez/element-core

## 0.5.0

### Minor Changes

- 8242e60: `@mapez/cesium-wc` has layers for services of ArcGIS, with the attributes of those of `@mapez/leaflet-wc`:

  - **`<cesium-arcgis-map-layer>` and `<cesium-arcgis-image-layer>`** show the ready-made tiles of a service if they are in web mercator or in degrees, and otherwise an image for each tile of the globe.
  - **Clicks** ask the service. `event.hit` is a list of features, or the value of the pixel. `featuresAt(latlng)` and `valueAt(latlng)` ask without a click.
  - **Logins:** a layer whose server wants one dispatches `cesium-login-needed`. `logIn` and `logOut` are the same as in `@mapez/leaflet-wc`, and one login counts for all maps of the page.

  In React, `featuresAt` of the WMS and WMTS layers is not among the props any more. It is a method, so it never worked as one. A WMTS layer that is removed before its server has answered has no error any more.

  `loadService` of `@mapez/arcgis-client` says with `bounds` where the data of a service is. `namesIn` of `@mapez/element-core` reads lists of names, which `@mapez/leaflet-wc` uses too.

- a32157c: `<cesium-map>` and its layers have the events of the globe:

  - **The events of the map** say where on the globe they are, with `latlng`, `cartesian` and `containerPoint`. This works with a `Viewer` of your own too.
  - **Layers have `hitTest`,** and get `event.hit`, as in `@mapez/leaflet-wc`. The topmost layer with a hit gets the event, also when it has to ask a server first. The others do not hear of it.
  - **`interactionsOf(viewer)`** of the new module `@mapez/cesium-wc/interactions` adds layers of your app: canvases over the globe, entities and other things in the scene, and imagery.
  - **`LayerElement`** is the base class for elements of other layers.

  `@mapez/interactions` has `dispatchOn`, `handlersFor` and `askOnClick` for layers that are elements, and an adapter can go by the event for the order of the layers. `ObjectElement` of `@mapez/element-core` knows the types of its events, and whether somebody listens.

- ed2170e: The new package `@mapez/cesium-wc` has web components for CesiumJS:

  - **`<cesium-map>`** is a globe. `position`, `height`, `heading`, `pitch` and `roll` move its camera, and say where it is now. It can also use a `Viewer` that your app already has.
  - **`<cesium-tile-layer>`** shows tiles by their address, also by one for Leaflet. The order on the page is the order on the globe.
  - **Modules for registering the elements and for React 19** work as those of `@mapez/leaflet-wc`.

  The new package `@mapez/element-core` has what the elements for any library share: options that are attributes and properties, and an object that lives as long as its element. `@mapez/leaflet-wc` uses it, and works as before.

- 04d23c2: TypeScript knows the events of more elements in `addEventListener` and `removeEventListener`:

  - **In a list of different elements,** an event has the types of all of them. `click` of a WMS layer and a feature layer of ArcGIS has a `latlng`, and the `hit` of one or the other. Before, it was a plain `Event`.
  - **`leaflet-ready`** has the Leaflet object of the element as `detail`, as `cesium-ready` has that of CesiumJS. Before, `detail` was an error.

  `EventsOf` of `@mapez/element-core` has the events of an element by name, and `LeafletElementEventMap` of `@mapez/leaflet-wc` those that all its elements have.

  Both methods find the events by the element that they are called on. So leave out the name of the event as a type, as in `addEventListener<"click">("click", …)`, which is an error now.

- d39baa1: The elements have the events of Leaflet, with the same names and with Leaflet's data on the event. Listeners stay when the element replaces its Leaflet object:

  - **`<leaflet-map>`:** the events of moving, zooming, dragging and resizing, of layers, popups and tooltips that come and go, of the layers control, of the user's location, of zooming to a box, and of the full screen.
  - **`<leaflet-marker>`:** `move`, and the events of dragging it.
  - **Tile layers:** `loading`, `load`, `tileload`, `tileerror` and the others of their tiles. Layers of ArcGIS have `loading` and `load`.
  - **Image and video overlays:** `load` and `error`.
  - **All layers:** `popupopen`, `popupclose`, `tooltipopen` and `tooltipclose`. A popup that stays open while its marker is replaced has none.

  Pointer events of `<leaflet-map>`, such as `click`, now have the `latlng`, `containerPoint` and `layerPoint` that they are at, unless Leaflet leaves them out, such as at the end of a drag. With a listener for `contextmenu` on `<leaflet-map>`, the browser does not show its own menu, as in Leaflet.

  Setting an option to the value that it has does nothing any more where it would replace the Leaflet object, load again or fire an event. So you can set the `center` of a map in `moveend`, or the `latLng` of a marker in `move`, which had no end before. `onlyChanges` does this for an option of an element made with `@mapez/element-core`.
