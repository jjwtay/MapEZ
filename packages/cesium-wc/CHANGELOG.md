# @mapez/cesium-wc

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

- f002e1b: The new element `<cesium-arcgis-feature-layer>` draws the points, lines and areas of a feature layer of ArcGIS over a globe, with the attributes of the one in `@mapez/leaflet-wc`:

  - **A canvas over the globe** shows them as the service says, or as your `styleOf` says for each feature. It is above all that CesiumJS draws, so terrain and entities do not hide it. Shapes end at the horizon.
  - **All events at once,** also `pointermove`, without a question to the server. `event.hit` is a list of features with their shapes, and `featuresAt(latlng)` gives them without an event.
  - **Only what the camera sees is loaded,** in at most 64 parts, also in a view to the horizon.
  - **Terrain, the flat map and the Columbus view** work, and so do logins.

  The parts work with any map library too:

  - **`PerspectiveView`** of `@mapez/client-core` tells a `FeatureStore` about a view to the horizon, where near places need smaller parts than far ones.
  - **`SourceCanvas`** of `@mapez/feature-canvas` loads the features of a source and draws them. `<leaflet-arcgis-feature-layer>` uses it now.
  - **`LineProjector`** of `@mapez/feature-canvas` says where whole lines are, for a map that has places out of sight. A `FeatureCanvas` takes it in place of a `Mapi`.

  A `FeatureCanvas` does not draw the points of a shape any more that are far beyond the canvas.

- ed2170e: The new package `@mapez/cesium-wc` has web components for CesiumJS:

  - **`<cesium-map>`** is a globe. `position`, `height`, `heading`, `pitch` and `roll` move its camera, and say where it is now. It can also use a `Viewer` that your app already has.
  - **`<cesium-tile-layer>`** shows tiles by their address, also by one for Leaflet. The order on the page is the order on the globe.
  - **Modules for registering the elements and for React 19** work as those of `@mapez/leaflet-wc`.

  The new package `@mapez/element-core` has what the elements for any library share: options that are attributes and properties, and an object that lives as long as its element. `@mapez/leaflet-wc` uses it, and works as before.

- 5d1b5f9: `@mapez/cesium-wc` has layers of map servers, with the attributes of those of `@mapez/leaflet-wc`:

  - **`<cesium-wms-tile-layer>`** shows the images of a WMS, in degrees or in web mercator.
  - **`<cesium-wmts-tile-layer>`** shows the tiles of a WMTS. It reads the addresses, the zooms and the area from the description of the server. It is in the new entry points `@mapez/cesium-wc/define-wmts` and `@mapez/cesium-wc/wmts`, since not every app needs what reads the description.
  - **Clicks** ask the server about the image that the globe shows there, and `event.hit` is a list of features. `featuresAt(latlng)` asks without a click. `readGml`, for servers without GeoJSON, is in `@mapez/cesium-wc/gml`.

  The lowest layer is stretched over the globe only when it shows the whole world.

  The clients can do more for any map library:

  - **`wmsImageUrl`** of `@mapez/wms-client` gives the address of an image.
  - **`chooseTiles`** of `@mapez/wmts-client` takes several grids, and says with `map` which one the tiles fit to. `misfit` of `@mapez/client-core` takes several too.

- 04d23c2: TypeScript knows the events of more elements in `addEventListener` and `removeEventListener`:

  - **In a list of different elements,** an event has the types of all of them. `click` of a WMS layer and a feature layer of ArcGIS has a `latlng`, and the `hit` of one or the other. Before, it was a plain `Event`.
  - **`leaflet-ready`** has the Leaflet object of the element as `detail`, as `cesium-ready` has that of CesiumJS. Before, `detail` was an error.

  `EventsOf` of `@mapez/element-core` has the events of an element by name, and `LeafletElementEventMap` of `@mapez/leaflet-wc` those that all its elements have.

  Both methods find the events by the element that they are called on. So leave out the name of the event as a type, as in `addEventListener<"click">("click", …)`, which is an error now.

- 3156faf: TypeScript knows the tag names of the elements. `document.querySelector("leaflet-map")` and `document.createElement("cesium-tile-layer")` give the class of the element, with its options and events, and so do `querySelectorAll` and `closest`. This needs no more than the import that registers the elements. `<leaflet-wmts-tile-layer>` and `<cesium-wmts-tile-layer>` are known with `/define-wmts` or `/wmts`.

  `LeafletElementTagNameMap` and `CesiumElementTagNameMap` have the class of each tag, for types of your own.

### Patch Changes

- Updated dependencies [0294982]
- Updated dependencies [8242e60]
- Updated dependencies [a32157c]
- Updated dependencies [f002e1b]
- Updated dependencies [ed2170e]
- Updated dependencies [5d1b5f9]
- Updated dependencies [04d23c2]
- Updated dependencies [efe454a]
- Updated dependencies [d39baa1]
- Updated dependencies [fde49b2]
  - @mapez/client-core@0.5.0
  - @mapez/arcgis-client@0.5.0
  - @mapez/feature-canvas@0.5.0
  - @mapez/element-core@0.5.0
  - @mapez/interactions@0.5.0
  - @mapez/wms-client@0.5.0
  - @mapez/wmts-client@0.5.0
  - @mapez/mapi@0.5.0
