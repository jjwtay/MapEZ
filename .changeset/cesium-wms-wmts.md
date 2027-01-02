---
"@mapez/cesium-wc": minor
"@mapez/wms-client": minor
"@mapez/wmts-client": minor
"@mapez/client-core": minor
---

`@mapez/cesium-wc` has layers of map servers, with the attributes of those of `@mapez/leaflet-wc`:

- **`<cesium-wms-tile-layer>`** shows the images of a WMS, in degrees or in web mercator.
- **`<cesium-wmts-tile-layer>`** shows the tiles of a WMTS. It reads the addresses, the zooms and the area from the description of the server. It is in the new entry points `@mapez/cesium-wc/define-wmts` and `@mapez/cesium-wc/wmts`, since not every app needs what reads the description.
- **Clicks** ask the server about the image that the globe shows there, and `event.hit` is a list of features. `featuresAt(latlng)` asks without a click. `readGml`, for servers without GeoJSON, is in `@mapez/cesium-wc/gml`.

The lowest layer is stretched over the globe only when it shows the whole world.

The clients can do more for any map library:

- **`wmsImageUrl`** of `@mapez/wms-client` gives the address of an image.
- **`chooseTiles`** of `@mapez/wmts-client` takes several grids, and says with `map` which one the tiles fit to. `misfit` of `@mapez/client-core` takes several too.
