---
"@mapez/mapi-proj4": patch
---

Fix areas that touch a pole in `projectShape`:

- **A sector across 180 degrees up to a pole,** such as from 170 to -170, was as wide as the whole world.
- **A band around the earth with corners only at 180 and -180** had no width.
- **An area around a pole that also has it on its outline** could throw in projections where the pole is infinitely far away, such as Web Mercator.

The code for shapes across 180 degrees and around a pole is in the new `@mapez/geometry`, which this package depends on now.
