---
"@mapez/leaflet-wc": minor
---

Users can turn layers on and off:

- **`<leaflet-layers-control>`** is the layers control of Leaflet. It lists the layers and groups that have a `layer-name`, and follows them when they come, go or move. Names are shown as text, and not as HTML.
- **`hidden`**, the attribute of HTML, takes a layer or a group off the map, and keeps its Leaflet object. The control sets it when a user turns a layer off, so that the layer stays off when something else of it changes.
- **`base-layer`** is for layers of which only one is shown at a time, also without the control. Showing another one hides the one before.

The control gives tile layers and images a z-index in the order of the page, but an element with a `z-index` keeps its own.

A popup that is `open` in a layer now also opens when the map gets its first view later than the layer.
