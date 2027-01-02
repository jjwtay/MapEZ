---
"@mapez/leaflet-wc": minor
---

The controls of Leaflet have elements, which go directly in a `<leaflet-map>`:

- **`<leaflet-control>`** shows its children in a corner of the map, such as a legend or a button. They can come and go, also in React.
- **`<leaflet-scale-control>` and `<leaflet-fullscreen-control>`** have all options of Leaflet.
- **`<leaflet-zoom-control>` and `<leaflet-attribution-control>`** take the place of the controls that the map has on its own, so that they can have another corner or other texts. `leaflet-prefix` is the `prefix` of Leaflet.
- **`position`** moves a control, and controls in the same corner have the order of their elements.

Extend `ControlElement` for a control of your own.

An attribution control that is added later now also says where the data of a `<leaflet-arcgis-feature-layer>` is from.
