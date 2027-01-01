---
"@mapez/leaflet-wc": patch
---

`<leaflet-wms-worker-layer>` draws just the tiles in a changed area again with `@map-worker/wms` 0.19 and later too. These can give the area in several coordinate systems, which was not known, so that every change asked for all tiles.
