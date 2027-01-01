---
"@mapez/leaflet-wc": minor
---

The new element `<leaflet-canvas-layer>` is a canvas for your own data that covers all of the map:

- **`draw(context, view)`** draws it, in the pixels of the map's container. It is called once for each frame that needs it, after the map has moved or you have called `redraw()`. The canvas is sharp on dense screens.
- **`hitTest(point)`** says what is at a pixel. The element then gets `click` and the other pointer events with that `hit`, which the layers below and the map do not get.
- **Extend `CanvasLayerElement`** for a layer with its own data, or set both as properties, also in React.
