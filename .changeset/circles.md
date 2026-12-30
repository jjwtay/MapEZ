---
"@mapez/geometry": minor
---

`cutArea` and `cutLines` can cut at a circle, for maps that end at one, such as those that show the earth from space: `{ type: "circle", center: { lng: -100, lat: 40 }, radius: 90 }`. Parts of areas are led along the circle, and those edges are marked as with a meridian.
