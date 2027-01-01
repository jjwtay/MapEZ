---
"@mapez/leaflet-wc": minor
---

Tile layers can take part in clicks. All grid, tile and WMS layers can have a `hitTest`, which says what is at a place, such as by asking a server:

- **The element gets the event** with its `hit`, in the same order as canvas layers, markers and the layers of `interactionsOf`. Its popup opens there.
- **`yield-after` and `give-up-after`** say how long a server is waited for.
- **`bubbling-pointer-events`** tells all layers with a hit, without a wait for the slow ones. In `interactionsOf`, the option `passesOn` does that.
