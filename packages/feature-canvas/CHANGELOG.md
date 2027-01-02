# @mapez/feature-canvas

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

### Patch Changes

- Updated dependencies [0294982]
- Updated dependencies [f002e1b]
- Updated dependencies [5d1b5f9]
- Updated dependencies [fde49b2]
  - @mapez/client-core@0.5.0
  - @mapez/mapi@0.5.0
