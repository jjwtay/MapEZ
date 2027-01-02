---
"@mapez/element-core": minor
"@mapez/cesium-wc": minor
"@mapez/leaflet-wc": minor
---

The new package `@mapez/cesium-wc` has web components for CesiumJS:

- **`<cesium-map>`** is a globe. `position`, `height`, `heading`, `pitch` and `roll` move its camera, and say where it is now. It can also use a `Viewer` that your app already has.
- **`<cesium-tile-layer>`** shows tiles by their address, also by one for Leaflet. The order on the page is the order on the globe.
- **Modules for registering the elements and for React 19** work as those of `@mapez/leaflet-wc`.

The new package `@mapez/element-core` has what the elements for any library share: options that are attributes and properties, and an object that lives as long as its element. `@mapez/leaflet-wc` uses it, and works as before.
