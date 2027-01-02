---
"@mapez/cesium-wc": minor
"@mapez/element-core": minor
"@mapez/leaflet-wc": minor
---

TypeScript knows the events of more elements in `addEventListener` and `removeEventListener`:

- **In a list of different elements,** an event has the types of all of them. `click` of a WMS layer and a feature layer of ArcGIS has a `latlng`, and the `hit` of one or the other. Before, it was a plain `Event`.
- **`leaflet-ready`** has the Leaflet object of the element as `detail`, as `cesium-ready` has that of CesiumJS. Before, `detail` was an error.

`EventsOf` of `@mapez/element-core` has the events of an element by name, and `LeafletElementEventMap` of `@mapez/leaflet-wc` those that all its elements have.

Both methods find the events by the element that they are called on. So leave out the name of the event as a type, as in `addEventListener<"click">("click", …)`, which is an error now.
