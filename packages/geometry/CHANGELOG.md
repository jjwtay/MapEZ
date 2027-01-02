# @mapez/geometry

## 0.5.0

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.0

### Minor Changes

- 0bba416: `cutArea` and `cutLines` can cut at a circle, for maps that end at one, such as those that show the earth from space: `{ type: "circle", center: { lng: -100, lat: 40 }, radius: 90 }`. Parts of areas are led along the circle, and those edges are marked as with a meridian.
- f0e780d: A new package without dependencies, for lines and areas in degrees:

  - **`cutArea` and `cutLines`** cut them at 180 degrees, as GeoJSON wants it, or at another meridian. Holes are cut too, areas around a pole get the way along it, and the edges that are only there because of the cut are marked.
  - **`unwrapRings`** lets longitudes go on past 180 degrees, and **`aroundPoles`** adds the way along the edge of the map. They were in `@mapez/mapi-proj4` before, and are for maps that repeat the world.
