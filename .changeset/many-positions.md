---
"@mapez/mapi-proj4": minor
---

`projectPositions` of a `Proj4Projection` projects many positions into one array, and can write into an array that you give it.

Everything else that projects is faster too, in all systems without a datum shift: the definition is looked at once, and not for each position. The numbers are the same as before, to the last digit.
