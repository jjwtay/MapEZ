# @mapez/mapi-proj4

## 0.5.0

### Patch Changes

- @mapez/geometry@0.5.0
  - @mapez/mapi@0.5.0

## 0.4.1

### Patch Changes

- @mapez/geometry@0.4.1
  - @mapez/mapi@0.4.1

## 0.4.0

### Minor Changes

- 14ded5a: `projectPositions` of a `Proj4Projection` projects many positions into one array, and can write into an array that you give it.

  Everything else that projects is faster too, in all systems without a datum shift: the definition is looked at once, and not for each position. The numbers are the same as before, to the last digit.

### Patch Changes

- 14ded5a: Fix errors that proj4 throws for some positions and points that are off the map. `unproject` now gives `undefined` for them, such as beside a map in Bonne (`+proj=bonne`) or far from one in oblique Mercator (`+proj=omerc`). `project` gives numbers that are not finite for a place that is infinitely far away in oblique Mercator, and `projectShape` gives `undefined`.
- 14ded5a: Fix the place in the exact middle of a Van der Grinten map (`+proj=vandg`), which proj4 does not find.
- @mapez/geometry@0.4.0
  - @mapez/mapi@0.4.0

## 0.3.0

### Minor Changes

- 2724466: `Proj4Projection` has an `edge`: where its map ends, at a meridian or at a circle. With `cutArea` and `cutLines` of `@mapez/geometry`, shapes can be cut there before they are projected, so that they are not torn and do not cover all of the map. It is measured with the projection itself, so it is also there for your own definitions.

### Patch Changes

- f0e780d: Fix areas that touch a pole in `projectShape`:

  - **A sector across 180 degrees up to a pole,** such as from 170 to -170, was as wide as the whole world.
  - **A band around the earth with corners only at 180 and -180** had no width.
  - **An area around a pole that also has it on its outline** could throw in projections where the pole is infinitely far away, such as Web Mercator.

  The code for shapes across 180 degrees and around a pole is in the new `@mapez/geometry`, which this package depends on now.

- 2724466: Fix shapes in `projectShape` that touch the edge of the map:

  - **In Mollweide and other maps with a curved edge,** positions exactly at the eastern edge were put at the western edge of the next world.
  - **In systems with another datum,** such as those of Austria and Belgium, positions at the edge could jump to the other side of the map.
  - **On conformal conic maps,** a shape with the pole that is infinitely far away was `undefined`. It now ends 5 degrees before that pole.

- Updated dependencies [0bba416]
- Updated dependencies [f0e780d]
  - @mapez/geometry@0.3.0
  - @mapez/mapi@0.3.0

## 0.2.0

### Minor Changes

- 8390dd9: Know more systems by their code, and the size of a unit:

  - **`Proj4Projection` and `Proj4Mapi` know `CRS:84`, `EPSG:102100`, `EPSG:3395`, `EPSG:3832`, `EPSG:32661`, `EPSG:32761`, `EPSG:3413`, `EPSG:3031`, `EPSG:3995`, `EPSG:5070`, `EPSG:3978` and `EPSG:3035`.** They are not registered with proj4, and a definition that you have registered for such a code goes first.
  - **`metersPerUnit` of `Proj4Projection`** is how many meters a unit has, such as for the scale of a map in feet. For degrees, it is that of one at the equator.

### Patch Changes

- @mapez/mapi@0.2.0
