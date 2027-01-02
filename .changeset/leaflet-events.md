---
"@mapez/leaflet-wc": minor
"@mapez/element-core": minor
---

The elements have the events of Leaflet, with the same names and with Leaflet's data on the event. Listeners stay when the element replaces its Leaflet object:

- **`<leaflet-map>`:** the events of moving, zooming, dragging and resizing, of layers, popups and tooltips that come and go, of the layers control, of the user's location, of zooming to a box, and of the full screen.
- **`<leaflet-marker>`:** `move`, and the events of dragging it.
- **Tile layers:** `loading`, `load`, `tileload`, `tileerror` and the others of their tiles. Layers of ArcGIS have `loading` and `load`.
- **Image and video overlays:** `load` and `error`.
- **All layers:** `popupopen`, `popupclose`, `tooltipopen` and `tooltipclose`. A popup that stays open while its marker is replaced has none.

Pointer events of `<leaflet-map>`, such as `click`, now have the `latlng`, `containerPoint` and `layerPoint` that they are at, unless Leaflet leaves them out, such as at the end of a drag. With a listener for `contextmenu` on `<leaflet-map>`, the browser does not show its own menu, as in Leaflet.

Setting an option to the value that it has does nothing any more where it would replace the Leaflet object, load again or fire an event. So you can set the `center` of a map in `moveend`, or the `latLng` of a marker in `move`, which had no end before. `onlyChanges` does this for an option of an element made with `@mapez/element-core`.
