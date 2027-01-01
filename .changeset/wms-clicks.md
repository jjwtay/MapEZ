---
"@mapez/leaflet-wc": minor
---

WMS layers ask their server what was clicked. With a listener for `click` or `contextmenu`, `<leaflet-wms-tile-layer>` and `<leaflet-wms-worker-layer>` use GetFeatureInfo by themselves:

- **`event.hit` is a list of features,** in the same form for each server and for the worker. Without features, the event goes on to the layers below.
- **`info-format`, `query-layers` and `feature-count`** say what to ask for.
- **`readInfo`** reads answers that are not GeoJSON. For GML and the XML of ArcGIS Server there is `readGml`, in the new entry point `@mapez/leaflet-wc/gml`.
- **`featuresAt(latlng)`** asks without a click.

In React, `mapAt` of `<leaflet-wms-worker-layer>` is not among the props any more. It is a method, so it never worked as one.
