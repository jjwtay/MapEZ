---
"@mapez/cesium-wc": minor
"@mapez/arcgis-client": minor
"@mapez/element-core": minor
"@mapez/leaflet-wc": patch
---

`@mapez/cesium-wc` has layers for services of ArcGIS, with the attributes of those of `@mapez/leaflet-wc`:

- **`<cesium-arcgis-map-layer>` and `<cesium-arcgis-image-layer>`** show the ready-made tiles of a service if they are in web mercator or in degrees, and otherwise an image for each tile of the globe.
- **Clicks** ask the service. `event.hit` is a list of features, or the value of the pixel. `featuresAt(latlng)` and `valueAt(latlng)` ask without a click.
- **Logins:** a layer whose server wants one dispatches `cesium-login-needed`. `logIn` and `logOut` are the same as in `@mapez/leaflet-wc`, and one login counts for all maps of the page.

In React, `featuresAt` of the WMS and WMTS layers is not among the props any more. It is a method, so it never worked as one. A WMTS layer that is removed before its server has answered has no error any more.

`loadService` of `@mapez/arcgis-client` says with `bounds` where the data of a service is. `namesIn` of `@mapez/element-core` reads lists of names, which `@mapez/leaflet-wc` uses too.
