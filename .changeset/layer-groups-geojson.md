---
"@mapez/leaflet-wc": minor
---

Layer groups and GeoJSON have elements:

- **`<leaflet-layer-group>`** has layers in it that come and go together, also other groups. They are in the pane of the group.
- **`<leaflet-feature-group>`** also has one popup, one tooltip and one listener for all of them. Its events have the `layer` that was clicked. `stopPropagation()` in a listener of the layer keeps an event from the group.
- **`<leaflet-geojson>`** draws its `data`. New data, another `leafletStyle` and other functions, such as `pointToLayer` and `filter`, keep the layer and an open popup. All features are in the pane of the element, also points.
- **`contentOf` of `<leaflet-popup>` and `<leaflet-tooltip>`** is a function that gives the content for the layer that it opens on, such as the name of a feature. A string is shown as text, and not as HTML.

`leafletOnEachFeature` is `onEachFeature` of Leaflet, because React takes a name that starts with `on` for that of an event.

Extend `GroupElement` for the group of a plugin.
