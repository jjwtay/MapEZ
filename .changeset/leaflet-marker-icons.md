---
"@mapez/leaflet-wc": minor
---

Markers can have another icon without JavaScript, with an element in the `<leaflet-marker>`:

- **`<leaflet-div-icon>`** is HTML. Its children are the icon, and can change while it is on the map, also with React.
- **`<leaflet-icon>`** is an image, which can have a shadow.
- **`<leaflet-default-icon>`** is the pin of Leaflet, in a `color` of your own.

A change of their options gives the marker a new icon, and the marker stays the same. Without the element, the marker has the icon of its `icon` property again, or else the default one. `MarkerIconElement` is the base class for icons of your own.

A popup or tooltip that is open on a marker now moves when another icon has another place for it, also with the `icon` property. Unsetting that property no longer replaces the marker.
