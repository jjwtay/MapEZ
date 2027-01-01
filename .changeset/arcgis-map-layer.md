---
"@mapez/leaflet-wc": minor
---

The new element `<leaflet-arcgis-map-layer>` shows a map service of ArcGIS, and asks it what was clicked:

- **Only the `url` is needed.** The element reads what the service has, and shows its tiles if they fit to the map. Otherwise there is one image of all that the map shows, without labels that are cut off.
- **`layers`** says which layers of the service are shown, by id or name.
- **`event.hit` is a list of features,** in the same form as for WMS layers. Without features, the event goes on to the layers below. `query-layers` and `tolerance` say what to ask for.
