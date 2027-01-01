---
"@mapez/interactions": minor
"@mapez/leaflet-wc": minor
---

The new package `@mapez/interactions` has the rules of `@mapez/leaflet-wc/interactions` for any map library: the topmost layer with a hit gets the event, slow servers are waited for, and the map gets what nobody wants. An adapter says where an event is on the map, and which layer is above which. `@mapez/leaflet-wc` uses it.
