---
"@mapez/leaflet-wc": minor
---

The new module `@mapez/leaflet-wc/interactions` gives an event to the topmost layer that has something there, and to no other. It is for layers of your own, such as canvases that cover all of the map:

- **`interactionsOf(map).add({ element, hitTest, on })`** adds a layer, at any time. The z-index of the panes and the order in them decide, together with markers and SVG shapes.
- **Layers that ask a server** can give a promise for clicks. `yieldAfter` and `giveUpAfter` say how long they are waited for.
- **Without a hit,** Leaflet gets the event as before. Nothing changes for maps that do not use it.
