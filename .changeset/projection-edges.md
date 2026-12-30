---
"@mapez/mapi-proj4": minor
---

`Proj4Projection` has an `edge`: where its map ends, at a meridian or at a circle. With `cutArea` and `cutLines` of `@mapez/geometry`, shapes can be cut there before they are projected, so that they are not torn and do not cover all of the map. It is measured with the projection itself, so it is also there for your own definitions.
