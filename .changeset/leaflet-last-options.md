---
"@mapez/leaflet-wc": minor
---

The elements have the last missing options of Leaflet:

- **Tile layers:** `url-values` has the values for placeholders of your own in the `url`, such as `{apikey}`. It also works for WMS and WMTS layers. Without a value for each placeholder, there is no layer yet, and the console says which one is missing.
- **Shapes:** `leaflet-class-name` is the class of the drawn `<path>`, for your own CSS.
- **Popups and tooltips:** `attribution` is on the map while one is open, and `bubbling-pointer-events` says whether the map gets the events of an `interactive` one.
