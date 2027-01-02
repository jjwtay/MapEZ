# Changelog

All `@mapez/*` packages have the same version and are released together. Each change is listed once, with the packages that it is for.

## 0.5.0

Released on 2027-01-02.

With 8 new packages:

- **`@mapez/cesium-wc`** has web components for CesiumJS, as `@mapez/leaflet-wc` has them for Leaflet.
- **`@mapez/wms-client`**, **`@mapez/wmts-client`**, **`@mapez/arcgis-client`** and **`@mapez/client-core`** talk to map servers, for any map library.
- **`@mapez/interactions`**, **`@mapez/feature-canvas`** and **`@mapez/element-core`** have the parts for clicks, for drawing features and for writing web components.

`@mapez/leaflet-wc` now has layers of ArcGIS and WMTS, clicks on the layers of servers, controls, layer groups, GeoJSON, marker icons, renderers and the events of Leaflet.

### New and changed

- The new element `<leaflet-arcgis-feature-layer>` draws the points, lines and areas of a feature layer of ArcGIS in the browser:

  - **Only what the map shows is loaded,** with the details that can be seen, and it is kept.
  - **It looks as the service says,** or as your `styleOf` says for each feature.
  - **It knows what is under the pointer at once,** so it has `click`, `pointermove` and all other events without a question to the server. `event.hit` is a list of features with their shapes.
  - **`where` and `fields`** say what to load, and logins work as for the other ArcGIS layers.

  The parts work with any map library too:

  - **`@mapez/feature-canvas`** is a new package. It draws features on a canvas, and finds the one under the pointer.
  - **`ArcGISFeatures`** of `@mapez/arcgis-client` loads features, and knows their symbols.
  - **`FeatureStore`** of `@mapez/client-core` loads what a map shows, from any source.

  _`@mapez/arcgis-client`, `@mapez/client-core`, `@mapez/feature-canvas`, `@mapez/leaflet-wc` ([0294982](https://github.com/jjwtay/MapEZ/commit/0294982))_

- The new element `<leaflet-arcgis-image-layer>` shows an image service of ArcGIS, such as for heights or satellite images:

  - **`raster-function` and `bands`** say how the server makes an image of the data.
  - **`event.hit` is the value of the pixel,** such as a height in meters, whatever the image shows. Where there is no data, the event goes on to the layers below. `query-raster-function` asks for something else, such as the slope.
  - **`valueAt(latlng)`** asks without a click.

  _`@mapez/leaflet-wc` ([c3a391a](https://github.com/jjwtay/MapEZ/commit/c3a391a))_

- The new element `<leaflet-arcgis-map-layer>` shows a map service of ArcGIS, and asks it what was clicked:

  - **Only the `url` is needed.** The element reads what the service has, and shows its tiles if they fit to the map. Otherwise there is one image of all that the map shows, without labels that are cut off.
  - **`layers`** says which layers of the service are shown, by id or name.
  - **`event.hit` is a list of features,** in the same form as for WMS layers. Without features, the event goes on to the layers below. `query-layers` and `tolerance` say what to ask for.

  _`@mapez/leaflet-wc` ([44011d7](https://github.com/jjwtay/MapEZ/commit/44011d7))_

- The new element `<leaflet-canvas-layer>` is a canvas for your own data that covers all of the map:

  - **`draw(context, view)`** draws it, in the pixels of the map's container. It is called once for each frame that needs it, after the map has moved or you have called `redraw()`. The canvas is sharp on dense screens.
  - **`hitTest(point)`** says what is at a pixel. The element then gets `click` and the other pointer events with that `hit`, which the layers below and the map do not get.
  - **Extend `CanvasLayerElement`** for a layer with its own data, or set both as properties, also in React.

  _`@mapez/leaflet-wc` ([decb106](https://github.com/jjwtay/MapEZ/commit/decb106))_

- The new package `@mapez/cesium-wc` has web components for CesiumJS:

  - **`<cesium-map>`** is a globe. `position`, `height`, `heading`, `pitch` and `roll` move its camera, and say where it is now. It can also use a `Viewer` that your app already has.
  - **`<cesium-tile-layer>`** shows tiles by their address, also by one for Leaflet. The order on the page is the order on the globe.
  - **Modules for registering the elements and for React 19** work as those of `@mapez/leaflet-wc`.

  The new package `@mapez/element-core` has what the elements for any library share: options that are attributes and properties, and an object that lives as long as its element. `@mapez/leaflet-wc` uses it, and works as before.

  _`@mapez/cesium-wc`, `@mapez/element-core`, `@mapez/leaflet-wc` ([ed2170e](https://github.com/jjwtay/MapEZ/commit/ed2170e))_

- Layers that ask a server can look at their own pixels first. With `drawn-within="4"`, a tile layer, a WMS layer or an ArcGIS layer is only asked where it has drawn something within 4 pixels of the event:

  - **Where the layer is transparent,** there is no request, and the layers below do not wait.
  - **Where it has something,** the pointer is a hand, if the element has a listener for `click`.
  - **Without the option,** or when the server does not let its images be read, all is as before.

  Layers of your own can do the same with `isDrawnAt` in `interactionsOf(map).add(…)`.

  _`@mapez/leaflet-wc` ([4f73a56](https://github.com/jjwtay/MapEZ/commit/4f73a56))_

- TypeScript knows the events of more elements in `addEventListener` and `removeEventListener`:

  - **In a list of different elements,** an event has the types of all of them. `click` of a WMS layer and a feature layer of ArcGIS has a `latlng`, and the `hit` of one or the other. Before, it was a plain `Event`.
  - **`leaflet-ready`** has the Leaflet object of the element as `detail`, as `cesium-ready` has that of CesiumJS. Before, `detail` was an error.

  `EventsOf` of `@mapez/element-core` has the events of an element by name, and `LeafletElementEventMap` of `@mapez/leaflet-wc` those that all its elements have.

  Both methods find the events by the element that they are called on. So leave out the name of the event as a type, as in `addEventListener<"click">("click", …)`, which is an error now.

  _`@mapez/cesium-wc`, `@mapez/element-core`, `@mapez/leaflet-wc` ([04d23c2](https://github.com/jjwtay/MapEZ/commit/04d23c2))_

- TypeScript knows the tag names of the elements. `document.querySelector("leaflet-map")` and `document.createElement("cesium-tile-layer")` give the class of the element, with its options and events, and so do `querySelectorAll` and `closest`. This needs no more than the import that registers the elements. `<leaflet-wmts-tile-layer>` and `<cesium-wmts-tile-layer>` are known with `/define-wmts` or `/wmts`.

  `LeafletElementTagNameMap` and `CesiumElementTagNameMap` have the class of each tag, for types of your own.

  _`@mapez/cesium-wc`, `@mapez/leaflet-wc` ([3156faf](https://github.com/jjwtay/MapEZ/commit/3156faf))_

- The new package `@mapez/interactions` has the rules of `@mapez/leaflet-wc/interactions` for any map library: the topmost layer with a hit gets the event, slow servers are waited for, and the map gets what nobody wants. An adapter says where an event is on the map, and which layer is above which. `@mapez/leaflet-wc` uses it.

  _`@mapez/interactions`, `@mapez/leaflet-wc` ([efe454a](https://github.com/jjwtay/MapEZ/commit/efe454a))_

- The new module `@mapez/leaflet-wc/interactions` gives an event to the topmost layer that has something there, and to no other. It is for layers of your own, such as canvases that cover all of the map:

  - **`interactionsOf(map).add({ element, hitTest, on })`** adds a layer, at any time. The z-index of the panes and the order in them decide, together with markers and SVG shapes.
  - **Layers that ask a server** can give a promise for clicks. `yieldAfter` and `giveUpAfter` say how long they are waited for.
  - **Without a hit,** Leaflet gets the event as before. Nothing changes for maps that do not use it.

  _`@mapez/leaflet-wc` ([f835036](https://github.com/jjwtay/MapEZ/commit/f835036))_

- Layer groups and GeoJSON have elements:

  - **`<leaflet-layer-group>`** has layers in it that come and go together, also other groups. They are in the pane of the group.
  - **`<leaflet-feature-group>`** also has one popup, one tooltip and one listener for all of them. Its events have the `layer` that was clicked. `stopPropagation()` in a listener of the layer keeps an event from the group.
  - **`<leaflet-geojson>`** draws its `data`. New data, another `leafletStyle` and other functions, such as `pointToLayer` and `filter`, keep the layer and an open popup. All features are in the pane of the element, also points.
  - **`contentOf` of `<leaflet-popup>` and `<leaflet-tooltip>`** is a function that gives the content for the layer that it opens on, such as the name of a feature. A string is shown as text, and not as HTML.

  `leafletOnEachFeature` is `onEachFeature` of Leaflet, because React takes a name that starts with `on` for that of an event.

  Extend `GroupElement` for the group of a plugin.

  _`@mapez/leaflet-wc` ([c08e96c](https://github.com/jjwtay/MapEZ/commit/c08e96c))_

- The controls of Leaflet have elements, which go directly in a `<leaflet-map>`:

  - **`<leaflet-control>`** shows its children in a corner of the map, such as a legend or a button. They can come and go, also in React.
  - **`<leaflet-scale-control>` and `<leaflet-fullscreen-control>`** have all options of Leaflet.
  - **`<leaflet-zoom-control>` and `<leaflet-attribution-control>`** take the place of the controls that the map has on its own, so that they can have another corner or other texts. `leaflet-prefix` is the `prefix` of Leaflet.
  - **`position`** moves a control, and controls in the same corner have the order of their elements.

  Extend `ControlElement` for a control of your own.

  An attribution control that is added later now also says where the data of a `<leaflet-arcgis-feature-layer>` is from.

  _`@mapez/leaflet-wc` ([d354207](https://github.com/jjwtay/MapEZ/commit/d354207))_

- The elements have the events of Leaflet, with the same names and with Leaflet's data on the event. Listeners stay when the element replaces its Leaflet object:

  - **`<leaflet-map>`:** the events of moving, zooming, dragging and resizing, of layers, popups and tooltips that come and go, of the layers control, of the user's location, of zooming to a box, and of the full screen.
  - **`<leaflet-marker>`:** `move`, and the events of dragging it.
  - **Tile layers:** `loading`, `load`, `tileload`, `tileerror` and the others of their tiles. Layers of ArcGIS have `loading` and `load`.
  - **Image and video overlays:** `load` and `error`.
  - **All layers:** `popupopen`, `popupclose`, `tooltipopen` and `tooltipclose`. A popup that stays open while its marker is replaced has none.

  Pointer events of `<leaflet-map>`, such as `click`, now have the `latlng`, `containerPoint` and `layerPoint` that they are at, unless Leaflet leaves them out, such as at the end of a drag. With a listener for `contextmenu` on `<leaflet-map>`, the browser does not show its own menu, as in Leaflet.

  Setting an option to the value that it has does nothing any more where it would replace the Leaflet object, load again or fire an event. So you can set the `center` of a map in `moveend`, or the `latLng` of a marker in `move`, which had no end before. `onlyChanges` does this for an option of an element made with `@mapez/element-core`.

  _`@mapez/element-core`, `@mapez/leaflet-wc` ([d39baa1](https://github.com/jjwtay/MapEZ/commit/d39baa1))_

- The elements have the last missing options of Leaflet:

  - **Tile layers:** `url-values` has the values for placeholders of your own in the `url`, such as `{apikey}`. It also works for WMS and WMTS layers. Without a value for each placeholder, there is no layer yet, and the console says which one is missing.
  - **Shapes:** `leaflet-class-name` is the class of the drawn `<path>`, for your own CSS.
  - **Popups and tooltips:** `attribution` is on the map while one is open, and `bubbling-pointer-events` says whether the map gets the events of an `interactive` one.

  _`@mapez/leaflet-wc` ([599d3c8](https://github.com/jjwtay/MapEZ/commit/599d3c8))_

- Users can turn layers on and off:

  - **`<leaflet-layers-control>`** is the layers control of Leaflet. It lists the layers and groups that have a `layer-name`, and follows them when they come, go or move. Names are shown as text, and not as HTML.
  - **`hidden`**, the attribute of HTML, takes a layer or a group off the map, and keeps its Leaflet object. The control sets it when a user turns a layer off, so that the layer stays off when something else of it changes.
  - **`base-layer`** is for layers of which only one is shown at a time, also without the control. Showing another one hides the one before.

  The control gives tile layers and images a z-index in the order of the page, but an element with a `z-index` keeps its own.

  A popup that is `open` in a layer now also opens when the map gets its first view later than the layer.

  _`@mapez/leaflet-wc` ([e7d1c1d](https://github.com/jjwtay/MapEZ/commit/e7d1c1d))_

- Markers can have another icon without JavaScript, with an element in the `<leaflet-marker>`:

  - **`<leaflet-div-icon>`** is HTML. Its children are the icon, and can change while it is on the map, also with React.
  - **`<leaflet-icon>`** is an image, which can have a shadow.
  - **`<leaflet-default-icon>`** is the pin of Leaflet, in a `color` of your own.

  A change of their options gives the marker a new icon, and the marker stays the same. Without the element, the marker has the icon of its `icon` property again, or else the default one. `MarkerIconElement` is the base class for icons of your own.

  A popup or tooltip that is open on a marker now moves when another icon has another place for it, also with the `icon` property. Unsetting that property no longer replaces the marker.

  _`@mapez/leaflet-wc` ([71bb04e](https://github.com/jjwtay/MapEZ/commit/71bb04e))_

- Shapes can be drawn on a canvas without JavaScript, which is faster than SVG when there are many:

  - **`<leaflet-canvas-renderer>`** draws the shapes, groups and GeoJSON that are in it on one canvas. With its `tolerance`, a click next to a thin line is still on it.
  - **`<leaflet-svg-renderer>`** draws them as SVG, with a `padding` of its own.

  `RendererElement` is the base class for renderers of your own.

  When `<leaflet-pane>` elements get another order, clicks now go to the shape on top also where canvases of two panes are above each other.

  _`@mapez/leaflet-wc` ([0fb3321](https://github.com/jjwtay/MapEZ/commit/0fb3321))_

- Users can log in to ArcGIS servers, for the layers that need it:

  - **The event `leaflet-login-needed`** tells that a server wants a login. It bubbles to the map, so the app can show its login form, or ignore it. The layer shows nothing until then, and the rest of the map works as usual.
  - **`logIn(server, login)`** takes a username and a password, a token, a function that gives a token, or what the browser has. All layers on that server load with it, also those that are added later. It rejects when the password is wrong.
  - **`logOut(server)`** ends it, and takes away what the layers show.

  Logins are only in memory. A password is exchanged for a token if the server has those, and then forgotten.

  _`@mapez/leaflet-wc` ([cae96f8](https://github.com/jjwtay/MapEZ/commit/cae96f8))_

- Four new packages talk to map servers, and work with any map library:

  - **`@mapez/wms-client`** asks a WMS what is at a place, and reads GeoJSON or GML.
  - **`@mapez/wmts-client`** finds the tiles of a WMTS that fit to a map, and asks what is at a place.
  - **`@mapez/arcgis-client`** has the tiles, the images, the features and the values of map and image services of ArcGIS, with logins.
  - **`@mapez/client-core`** has what they share: the form of features, places in a reference system, and the grids of maps.

  `@mapez/leaflet-wc` now uses them for its layers.

  _`@mapez/arcgis-client`, `@mapez/client-core`, `@mapez/leaflet-wc`, `@mapez/wms-client`, `@mapez/wmts-client` ([fde49b2](https://github.com/jjwtay/MapEZ/commit/fde49b2))_

- Tile layers can take part in clicks. All grid, tile and WMS layers can have a `hitTest`, which says what is at a place, such as by asking a server:

  - **The element gets the event** with its `hit`, in the same order as canvas layers, markers and the layers of `interactionsOf`. Its popup opens there.
  - **`yield-after` and `give-up-after`** say how long a server is waited for.
  - **`bubbling-pointer-events`** tells all layers with a hit, without a wait for the slow ones. In `interactionsOf`, the option `passesOn` does that.

  _`@mapez/leaflet-wc` ([8f2a51a](https://github.com/jjwtay/MapEZ/commit/8f2a51a))_

- WMS layers ask their server what was clicked. With a listener for `click` or `contextmenu`, `<leaflet-wms-tile-layer>` and `<leaflet-wms-worker-layer>` use GetFeatureInfo by themselves:

  - **`event.hit` is a list of features,** in the same form for each server and for the worker. Without features, the event goes on to the layers below.
  - **`info-format`, `query-layers` and `feature-count`** say what to ask for.
  - **`readInfo`** reads answers that are not GeoJSON. For GML and the XML of ArcGIS Server there is `readGml`, in the new entry point `@mapez/leaflet-wc/gml`.
  - **`featuresAt(latlng)`** asks without a click.

  In React, `mapAt` of `<leaflet-wms-worker-layer>` is not among the props any more. It is a method, so it never worked as one.

  _`@mapez/leaflet-wc` ([24b902d](https://github.com/jjwtay/MapEZ/commit/24b902d))_

- Two new elements show the tiles of WMTS, which share their code with the WMS layers:

  - **`<leaflet-wmts-tile-layer>`** is for a server. It needs the address and the name of a `layer`, and reads the rest from the description of the server: the addresses, the zooms and the format. It is in the new entry points `@mapez/leaflet-wc/define-wmts` and `@mapez/leaflet-wc/wmts`, since not every app needs what reads the description.
  - **`<leaflet-wmts-worker-layer>`** is for `@map-worker/wmts`, which draws the tiles in a web worker.
  - **Clicks** ask the server or the worker, and `event.hit` is a list of features as for WMS. For a server that only has images, `wms-url` is the address of a WMS that answers instead.

  `<leaflet-arcgis-map-layer>` now also uses ready-made tiles that start at another place than those of the map, as long as they fit to them.

  _`@mapez/leaflet-wc` ([3477686](https://github.com/jjwtay/MapEZ/commit/3477686))_

- `@mapez/cesium-wc` has layers for services of ArcGIS, with the attributes of those of `@mapez/leaflet-wc`:

  - **`<cesium-arcgis-map-layer>` and `<cesium-arcgis-image-layer>`** show the ready-made tiles of a service if they are in web mercator or in degrees, and otherwise an image for each tile of the globe.
  - **Clicks** ask the service. `event.hit` is a list of features, or the value of the pixel. `featuresAt(latlng)` and `valueAt(latlng)` ask without a click.
  - **Logins:** a layer whose server wants one dispatches `cesium-login-needed`. `logIn` and `logOut` are the same as in `@mapez/leaflet-wc`, and one login counts for all maps of the page.

  In React, `featuresAt` of the WMS and WMTS layers is not among the props any more. It is a method, so it never worked as one. A WMTS layer that is removed before its server has answered has no error any more.

  `loadService` of `@mapez/arcgis-client` says with `bounds` where the data of a service is. `namesIn` of `@mapez/element-core` reads lists of names, which `@mapez/leaflet-wc` uses too.

  _`@mapez/arcgis-client`, `@mapez/cesium-wc`, `@mapez/element-core`, `@mapez/leaflet-wc` ([8242e60](https://github.com/jjwtay/MapEZ/commit/8242e60))_

- `<cesium-map>` and its layers have the events of the globe:

  - **The events of the map** say where on the globe they are, with `latlng`, `cartesian` and `containerPoint`. This works with a `Viewer` of your own too.
  - **Layers have `hitTest`,** and get `event.hit`, as in `@mapez/leaflet-wc`. The topmost layer with a hit gets the event, also when it has to ask a server first. The others do not hear of it.
  - **`interactionsOf(viewer)`** of the new module `@mapez/cesium-wc/interactions` adds layers of your app: canvases over the globe, entities and other things in the scene, and imagery.
  - **`LayerElement`** is the base class for elements of other layers.

  `@mapez/interactions` has `dispatchOn`, `handlersFor` and `askOnClick` for layers that are elements, and an adapter can go by the event for the order of the layers. `ObjectElement` of `@mapez/element-core` knows the types of its events, and whether somebody listens.

  _`@mapez/cesium-wc`, `@mapez/element-core`, `@mapez/interactions`, `@mapez/leaflet-wc` ([a32157c](https://github.com/jjwtay/MapEZ/commit/a32157c))_

- The new element `<cesium-arcgis-feature-layer>` draws the points, lines and areas of a feature layer of ArcGIS over a globe, with the attributes of the one in `@mapez/leaflet-wc`:

  - **A canvas over the globe** shows them as the service says, or as your `styleOf` says for each feature. It is above all that CesiumJS draws, so terrain and entities do not hide it. Shapes end at the horizon.
  - **All events at once,** also `pointermove`, without a question to the server. `event.hit` is a list of features with their shapes, and `featuresAt(latlng)` gives them without an event.
  - **Only what the camera sees is loaded,** in at most 64 parts, also in a view to the horizon.
  - **Terrain, the flat map and the Columbus view** work, and so do logins.

  The parts work with any map library too:

  - **`PerspectiveView`** of `@mapez/client-core` tells a `FeatureStore` about a view to the horizon, where near places need smaller parts than far ones.
  - **`SourceCanvas`** of `@mapez/feature-canvas` loads the features of a source and draws them. `<leaflet-arcgis-feature-layer>` uses it now.
  - **`LineProjector`** of `@mapez/feature-canvas` says where whole lines are, for a map that has places out of sight. A `FeatureCanvas` takes it in place of a `Mapi`.

  A `FeatureCanvas` does not draw the points of a shape any more that are far beyond the canvas.

  _`@mapez/cesium-wc`, `@mapez/client-core`, `@mapez/feature-canvas`, `@mapez/leaflet-wc` ([f002e1b](https://github.com/jjwtay/MapEZ/commit/f002e1b))_

- `@mapez/cesium-wc` has layers of map servers, with the attributes of those of `@mapez/leaflet-wc`:

  - **`<cesium-wms-tile-layer>`** shows the images of a WMS, in degrees or in web mercator.
  - **`<cesium-wmts-tile-layer>`** shows the tiles of a WMTS. It reads the addresses, the zooms and the area from the description of the server. It is in the new entry points `@mapez/cesium-wc/define-wmts` and `@mapez/cesium-wc/wmts`, since not every app needs what reads the description.
  - **Clicks** ask the server about the image that the globe shows there, and `event.hit` is a list of features. `featuresAt(latlng)` asks without a click. `readGml`, for servers without GeoJSON, is in `@mapez/cesium-wc/gml`.

  The lowest layer is stretched over the globe only when it shows the whole world.

  The clients can do more for any map library:

  - **`wmsImageUrl`** of `@mapez/wms-client` gives the address of an image.
  - **`chooseTiles`** of `@mapez/wmts-client` takes several grids, and says with `map` which one the tiles fit to. `misfit` of `@mapez/client-core` takes several too.

  _`@mapez/cesium-wc`, `@mapez/client-core`, `@mapez/wms-client`, `@mapez/wmts-client` ([5d1b5f9](https://github.com/jjwtay/MapEZ/commit/5d1b5f9))_

### Fixed

- A TypeScript app that uses `@mapez/leaflet-wc` without the optional `@map-worker/wms` and `@map-worker/wmts` compiles now, also without `skipLibCheck`. Before, the types of the package needed them, and `@map-worker/core` too.

  `WMSWorkerLayerClient`, `WMTSWorkerLayerClient` and `WMSWorkerPointMap` are now types of this package, with just what the layers use. The clients of `@map-worker/*` fit as before, and so does what `mapAt` gives for `getFeatureInfo`. If you read the client back from an element to ask it for more, such as a `time`, use your own variable of the client in place of `element.client`.

  _`@mapez/leaflet-wc` ([8f47c8e](https://github.com/jjwtay/MapEZ/commit/8f47c8e))_

## 0.4.1

Released on 2027-01-01.

### Fixed

- `<leaflet-wms-worker-layer>` draws just the tiles in a changed area again with `@map-worker/wms` 0.19 and later too. These can give the area in several coordinate systems, which was not known, so that every change asked for all tiles.

  _`@mapez/leaflet-wc` ([d16f232](https://github.com/jjwtay/MapEZ/commit/d16f232))_

## 0.4.0

Released on 2026-12-30.

### New and changed

- `projectPositions` of a `Proj4Projection` projects many positions into one array, and can write into an array that you give it.

  Everything else that projects is faster too, in all systems without a datum shift: the definition is looked at once, and not for each position. The numbers are the same as before, to the last digit.

  _`@mapez/mapi-proj4` ([14ded5a](https://github.com/jjwtay/MapEZ/commit/14ded5a))_

### Fixed

- Fix errors that proj4 throws for some positions and points that are off the map. `unproject` now gives `undefined` for them, such as beside a map in Bonne (`+proj=bonne`) or far from one in oblique Mercator (`+proj=omerc`). `project` gives numbers that are not finite for a place that is infinitely far away in oblique Mercator, and `projectShape` gives `undefined`.

  _`@mapez/mapi-proj4` ([14ded5a](https://github.com/jjwtay/MapEZ/commit/14ded5a))_

- Fix the place in the exact middle of a Van der Grinten map (`+proj=vandg`), which proj4 does not find.

  _`@mapez/leaflet-proj4`, `@mapez/mapi-proj4` ([14ded5a](https://github.com/jjwtay/MapEZ/commit/14ded5a))_

## 0.3.0

Released on 2026-12-30.

With the new package `@mapez/geometry`.

### New and changed

- `Proj4Projection` has an `edge`: where its map ends, at a meridian or at a circle. With `cutArea` and `cutLines` of `@mapez/geometry`, shapes can be cut there before they are projected, so that they are not torn and do not cover all of the map. It is measured with the projection itself, so it is also there for your own definitions.

  _`@mapez/mapi-proj4` ([2724466](https://github.com/jjwtay/MapEZ/commit/2724466))_

- `cutArea` and `cutLines` can cut at a circle, for maps that end at one, such as those that show the earth from space: `{ type: "circle", center: { lng: -100, lat: 40 }, radius: 90 }`. Parts of areas are led along the circle, and those edges are marked as with a meridian.

  _`@mapez/geometry` ([0bba416](https://github.com/jjwtay/MapEZ/commit/0bba416))_

- A new package without dependencies, for lines and areas in degrees:

  - **`cutArea` and `cutLines`** cut them at 180 degrees, as GeoJSON wants it, or at another meridian. Holes are cut too, areas around a pole get the way along it, and the edges that are only there because of the cut are marked.
  - **`unwrapRings`** lets longitudes go on past 180 degrees, and **`aroundPoles`** adds the way along the edge of the map. They were in `@mapez/mapi-proj4` before, and are for maps that repeat the world.

  _`@mapez/geometry` ([f0e780d](https://github.com/jjwtay/MapEZ/commit/f0e780d))_

### Fixed

- Fix areas that touch a pole in `projectShape`:

  - **A sector across 180 degrees up to a pole,** such as from 170 to -170, was as wide as the whole world.
  - **A band around the earth with corners only at 180 and -180** had no width.
  - **An area around a pole that also has it on its outline** could throw in projections where the pole is infinitely far away, such as Web Mercator.

  The code for shapes across 180 degrees and around a pole is in the new `@mapez/geometry`, which this package depends on now.

  _`@mapez/mapi-proj4` ([f0e780d](https://github.com/jjwtay/MapEZ/commit/f0e780d))_

- Fix shapes in `projectShape` that touch the edge of the map:

  - **In Mollweide and other maps with a curved edge,** positions exactly at the eastern edge were put at the western edge of the next world.
  - **In systems with another datum,** such as those of Austria and Belgium, positions at the edge could jump to the other side of the map.
  - **On conformal conic maps,** a shape with the pole that is infinitely far away was `undefined`. It now ends 5 degrees before that pole.

  _`@mapez/mapi-proj4` ([2724466](https://github.com/jjwtay/MapEZ/commit/2724466))_

## 0.2.0

Released on 2026-12-30.

### New and changed

- Know more systems by their code, and the size of a unit:

  - **`Proj4Projection` and `Proj4Mapi` know `CRS:84`, `EPSG:102100`, `EPSG:3395`, `EPSG:3832`, `EPSG:32661`, `EPSG:32761`, `EPSG:3413`, `EPSG:3031`, `EPSG:3995`, `EPSG:5070`, `EPSG:3978` and `EPSG:3035`.** They are not registered with proj4, and a definition that you have registered for such a code goes first.
  - **`metersPerUnit` of `Proj4Projection`** is how many meters a unit has, such as for the scale of a map in feet. For degrees, it is that of one at the equator.

  _`@mapez/mapi-proj4` ([8390dd9](https://github.com/jjwtay/MapEZ/commit/8390dd9))_

## 0.1.0

Released on 2026-12-29.

The first release, with 8 packages:

- **`@mapez/mapi`** is the interface for projecting places to pixels, and **`@mapez/mapi-leaflet`**, **`@mapez/mapi-cesium`**, **`@mapez/mapi-cesium-worker`** and **`@mapez/mapi-proj4`** do it for Leaflet 2, CesiumJS, a web worker and no map library at all.
- **`@mapez/leaflet-wc`** has web components for Leaflet 2.
- **`@mapez/leaflet-proj4`** shows Leaflet maps in any projection that proj4js knows.
- **`@mapez/cesium-overlay`** puts a canvas over a CesiumJS viewer.
