---
"@mapez/geometry": minor
---

A new package without dependencies, for lines and areas in degrees:

- **`cutArea` and `cutLines`** cut them at 180 degrees, as GeoJSON wants it, or at another meridian. Holes are cut too, areas around a pole get the way along it, and the edges that are only there because of the cut are marked.
- **`unwrapRings`** lets longitudes go on past 180 degrees, and **`aroundPoles`** adds the way along the edge of the map. They were in `@mapez/mapi-proj4` before, and are for maps that repeat the world.
