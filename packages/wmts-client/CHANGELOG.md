# @mapez/wmts-client

## 0.5.0

### Minor Changes

- 5d1b5f9: `@mapez/cesium-wc` has layers of map servers, with the attributes of those of `@mapez/leaflet-wc`:

  - **`<cesium-wms-tile-layer>`** shows the images of a WMS, in degrees or in web mercator.
  - **`<cesium-wmts-tile-layer>`** shows the tiles of a WMTS. It reads the addresses, the zooms and the area from the description of the server. It is in the new entry points `@mapez/cesium-wc/define-wmts` and `@mapez/cesium-wc/wmts`, since not every app needs what reads the description.
  - **Clicks** ask the server about the image that the globe shows there, and `event.hit` is a list of features. `featuresAt(latlng)` asks without a click. `readGml`, for servers without GeoJSON, is in `@mapez/cesium-wc/gml`.

  The lowest layer is stretched over the globe only when it shows the whole world.

  The clients can do more for any map library:

  - **`wmsImageUrl`** of `@mapez/wms-client` gives the address of an image.
  - **`chooseTiles`** of `@mapez/wmts-client` takes several grids, and says with `map` which one the tiles fit to. `misfit` of `@mapez/client-core` takes several too.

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
