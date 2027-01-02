---
"@mapez/cesium-wc": minor
"@mapez/client-core": minor
"@mapez/feature-canvas": minor
"@mapez/leaflet-wc": patch
---

The new element `<cesium-arcgis-feature-layer>` draws the points, lines and areas of a feature layer of ArcGIS over a globe, with the attributes of the one in `@mapez/leaflet-wc`:

- **A canvas over the globe** shows them as the service says, or as your `styleOf` says for each feature. It is above all that CesiumJS draws, so terrain and entities do not hide it. Shapes end at the horizon.
- **All events at once,** also `pointermove`, without a question to the server. `event.hit` is a list of features with their shapes, and `featuresAt(latlng)` gives them without an event.
- **Only what the camera sees is loaded,** in at most 64 parts, also in a view to the horizon.
- **Terrain, the flat map and the Columbus view** work, and so do logins.

The parts work with any map library too:

- **`PerspectiveView`** of `@mapez/client-core` tells a `FeatureStore` about a view to the horizon, where near places need smaller parts than far ones.
- **`SourceCanvas`** of `@mapez/feature-canvas` loads the features of a source and draws them. `<leaflet-arcgis-feature-layer>` uses it now.
- **`LineProjector`** of `@mapez/feature-canvas` says where whole lines are, for a map that has places out of sight. A `FeatureCanvas` takes it in place of a `Mapi`.

A `FeatureCanvas` does not draw the points of a shape any more that are far beyond the canvas.
