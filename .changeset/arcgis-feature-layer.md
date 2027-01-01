---
"@mapez/client-core": minor
"@mapez/arcgis-client": minor
"@mapez/feature-canvas": minor
"@mapez/leaflet-wc": minor
---

The new element `<leaflet-arcgis-feature-layer>` draws the points, lines and areas of a feature layer of ArcGIS in the browser:

- **Only what the map shows is loaded,** with the details that can be seen, and it is kept.
- **It looks as the service says,** or as your `styleOf` says for each feature.
- **It knows what is under the pointer at once,** so it has `click`, `pointermove` and all other events without a question to the server. `event.hit` is a list of features with their shapes.
- **`where` and `fields`** say what to load, and logins work as for the other ArcGIS layers.

The parts work with any map library too:

- **`@mapez/feature-canvas`** is a new package. It draws features on a canvas, and finds the one under the pointer.
- **`ArcGISFeatures`** of `@mapez/arcgis-client` loads features, and knows their symbols.
- **`FeatureStore`** of `@mapez/client-core` loads what a map shows, from any source.
