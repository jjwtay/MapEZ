---
"@mapez/cesium-wc": minor
---

Markers and popups for CesiumJS:

- **`<cesium-marker>`** is a pin in any `color`, or an `image`. It stands on the ground, also on mountains, or at a height, and has `click` and all other events of a layer.
- **`<cesium-popup>`** shows HTML over the globe. In a marker, it opens with a click on that. In another layer, such as of a WMS, it opens where that was clicked, and `contentOf` makes its content from what was hit. Directly in a map, it is at its `latlng`.
- **Popups follow their place** while the camera moves, and are hidden while it is beyond the horizon. The events `popupopen` and `popupclose` bubble to the map.
