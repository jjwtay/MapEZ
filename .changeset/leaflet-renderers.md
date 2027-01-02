---
"@mapez/leaflet-wc": minor
---

Shapes can be drawn on a canvas without JavaScript, which is faster than SVG when there are many:

- **`<leaflet-canvas-renderer>`** draws the shapes, groups and GeoJSON that are in it on one canvas. With its `tolerance`, a click next to a thin line is still on it.
- **`<leaflet-svg-renderer>`** draws them as SVG, with a `padding` of its own.

`RendererElement` is the base class for renderers of your own.

When `<leaflet-pane>` elements get another order, clicks now go to the shape on top also where canvases of two panes are above each other.
