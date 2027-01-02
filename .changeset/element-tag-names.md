---
"@mapez/cesium-wc": minor
"@mapez/leaflet-wc": minor
---

TypeScript knows the tag names of the elements. `document.querySelector("leaflet-map")` and `document.createElement("cesium-tile-layer")` give the class of the element, with its options and events, and so do `querySelectorAll` and `closest`. This needs no more than the import that registers the elements. `<leaflet-wmts-tile-layer>` and `<cesium-wmts-tile-layer>` are known with `/define-wmts` or `/wmts`.

`LeafletElementTagNameMap` and `CesiumElementTagNameMap` have the class of each tag, for types of your own.
