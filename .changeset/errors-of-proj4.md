---
"@mapez/mapi-proj4": patch
---

Fix errors that proj4 throws for some positions and points that are off the map. `unproject` now gives `undefined` for them, such as beside a map in Bonne (`+proj=bonne`) or far from one in oblique Mercator (`+proj=omerc`). `project` gives numbers that are not finite for a place that is infinitely far away in oblique Mercator, and `projectShape` gives `undefined`.
