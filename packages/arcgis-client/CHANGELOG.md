# @mapez/arcgis-client

## 0.5.0

### Minor Changes

- 0294982: The new element `<leaflet-arcgis-feature-layer>` draws the points, lines and areas of a feature layer of ArcGIS in the browser:

  - **Only what the map shows is loaded,** with the details that can be seen, and it is kept.
  - **It looks as the service says,** or as your `styleOf` says for each feature.
  - **It knows what is under the pointer at once,** so it has `click`, `pointermove` and all other events without a question to the server. `event.hit` is a list of features with their shapes.
  - **`where` and `fields`** say what to load, and logins work as for the other ArcGIS layers.

  The parts work with any map library too:

  - **`@mapez/feature-canvas`** is a new package. It draws features on a canvas, and finds the one under the pointer.
  - **`ArcGISFeatures`** of `@mapez/arcgis-client` loads features, and knows their symbols.
  - **`FeatureStore`** of `@mapez/client-core` loads what a map shows, from any source.

- 8242e60: `@mapez/cesium-wc` has layers for services of ArcGIS, with the attributes of those of `@mapez/leaflet-wc`:

  - **`<cesium-arcgis-map-layer>` and `<cesium-arcgis-image-layer>`** show the ready-made tiles of a service if they are in web mercator or in degrees, and otherwise an image for each tile of the globe.
  - **Clicks** ask the service. `event.hit` is a list of features, or the value of the pixel. `featuresAt(latlng)` and `valueAt(latlng)` ask without a click.
  - **Logins:** a layer whose server wants one dispatches `cesium-login-needed`. `logIn` and `logOut` are the same as in `@mapez/leaflet-wc`, and one login counts for all maps of the page.

  In React, `featuresAt` of the WMS and WMTS layers is not among the props any more. It is a method, so it never worked as one. A WMTS layer that is removed before its server has answered has no error any more.

  `loadService` of `@mapez/arcgis-client` says with `bounds` where the data of a service is. `namesIn` of `@mapez/element-core` reads lists of names, which `@mapez/leaflet-wc` uses too.

- fde49b2: Four new packages talk to map servers, and work with any map library:

  - **`@mapez/wms-client`** asks a WMS what is at a place, and reads GeoJSON or GML.
  - **`@mapez/wmts-client`** finds the tiles of a WMTS that fit to a map, and asks what is at a place.
  - **`@mapez/arcgis-client`** has the tiles, the images, the features and the values of map and image services of ArcGIS, with logins.
  - **`@mapez/client-core`** has what they share: the form of features, places in a reference system, and the grids of maps.

  `@mapez/leaflet-wc` now uses them for its layers.

### Patch Changes

- Updated dependencies [0294982]
- Updated dependencies [f002e1b]
- Updated dependencies [5d1b5f9]
- Updated dependencies [fde49b2]
  - @mapez/client-core@0.5.0
