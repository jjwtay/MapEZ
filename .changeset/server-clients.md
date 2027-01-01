---
"@mapez/client-core": minor
"@mapez/wms-client": minor
"@mapez/wmts-client": minor
"@mapez/arcgis-client": minor
"@mapez/leaflet-wc": minor
---

Four new packages talk to map servers, and work with any map library:

- **`@mapez/wms-client`** asks a WMS what is at a place, and reads GeoJSON or GML.
- **`@mapez/wmts-client`** finds the tiles of a WMTS that fit to a map, and asks what is at a place.
- **`@mapez/arcgis-client`** has the tiles, the images, the features and the values of map and image services of ArcGIS, with logins.
- **`@mapez/client-core`** has what they share: the form of features, places in a reference system, and the grids of maps.

`@mapez/leaflet-wc` now uses them for its layers.
