---
"@mapez/leaflet-wc": minor
---

Layers that ask a server can look at their own pixels first. With `drawn-within="4"`, a tile layer, a WMS layer or an ArcGIS layer is only asked where it has drawn something within 4 pixels of the event:

- **Where the layer is transparent,** there is no request, and the layers below do not wait.
- **Where it has something,** the pointer is a hand, if the element has a listener for `click`.
- **Without the option,** or when the server does not let its images be read, all is as before.

Layers of your own can do the same with `isDrawnAt` in `interactionsOf(map).add(…)`.
