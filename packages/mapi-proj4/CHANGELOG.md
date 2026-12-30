# @mapez/mapi-proj4

## 0.2.0

### Minor Changes

- 8390dd9: Know more systems by their code, and the size of a unit:

  - **`Proj4Projection` and `Proj4Mapi` know `CRS:84`, `EPSG:102100`, `EPSG:3395`, `EPSG:3832`, `EPSG:32661`, `EPSG:32761`, `EPSG:3413`, `EPSG:3031`, `EPSG:3995`, `EPSG:5070`, `EPSG:3978` and `EPSG:3035`.** They are not registered with proj4, and a definition that you have registered for such a code goes first.
  - **`metersPerUnit` of `Proj4Projection`** is how many meters a unit has, such as for the scale of a map in feet. For degrees, it is that of one at the equator.

### Patch Changes

- @mapez/mapi@0.2.0
