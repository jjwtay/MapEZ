---
"@mapez/leaflet-wc": minor
---

Two new elements show the tiles of WMTS, which share their code with the WMS layers:

- **`<leaflet-wmts-tile-layer>`** is for a server. It needs the address and the name of a `layer`, and reads the rest from the description of the server: the addresses, the zooms and the format. It is in the new entry points `@mapez/leaflet-wc/define-wmts` and `@mapez/leaflet-wc/wmts`, and needs `@wmts-ts/parser`, `@wmts-ts/request` and `@xmlez/adapter-domparser`.
- **`<leaflet-wmts-worker-layer>`** is for `@map-worker/wmts`, which draws the tiles in a web worker.
- **Clicks** ask the server or the worker, and `event.hit` is a list of features as for WMS. For a server that only has images, `wms-url` is the address of a WMS that answers instead.

`<leaflet-arcgis-map-layer>` now also uses ready-made tiles that start at another place than those of the map, as long as they fit to them.
