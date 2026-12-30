# @mapez/mapi-proj4

A `Mapi` implementation that projects positions with [proj4js](https://github.com/proj4js/proj4js). It needs no map library or DOM: give it the viewport's geographic bounds and its size in pixels.

## Install

```sh
npm install @mapez/mapi-proj4
```

## Usage

```ts
import { Proj4Mapi } from "@mapez/mapi-proj4";

const mapi = new Proj4Mapi({
  bounds: { north: 51.7, south: 51.3, east: 0.3, west: -0.5 },
  width: 800,
  height: 600,
  // projection: "EPSG:3857", // the default
});

mapi.latLngAltToContainerPoint({ lat: 51.7, lng: -0.5 }); // { x: 0, y: 0 }
mapi.latLngAltToContainerPoint({ lat: 51.3, lng: 0.3 }); // { x: 800, y: 600 }

// When the view pans, zooms or resizes:
mapi.setViewport({
  bounds: { north: 52, south: 51, east: 1, west: -1 },
  width: 1024,
  height: 768,
});
```

## Viewport

| Option            | Type                            | Description                                                                                       |
| ----------------- | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| `bounds`          | `{ north, south, east, west }`  | The area shown, in WGS 84 degrees. `north > south`; `west > east` crosses the antimeridian.       |
| `projectedBounds` | `[minX, minY, maxX, maxY]`      | The area in the units of the projection instead of `bounds`, such as the `BBOX` of a WMS request. |
| `width`           | `number`                        | Container width in pixels, greater than 0.                                                        |
| `height`          | `number`                        | Container height in pixels, greater than 0.                                                       |
| `projection`      | `string`, default `"EPSG:3857"` | A [code](#systems), a PROJ string or WKT. Or a `Proj4Projection`.                                 |

The bounds' four corners are projected and their bounding box is stretched to fill the container, so in cylindrical projections such as Web Mercator the north-west corner lands at `(0, 0)` and the south-east corner at `(width, height)`.

## Systems

proj4 knows web mercator, `EPSG:4326`, `EPSG:4269`, UTM and the poles in `EPSG:5041` and `EPSG:5042` by their code. This package adds:

| Code                       | What it is                                                      |
| -------------------------- | --------------------------------------------------------------- |
| `CRS:84`                   | Another name of `EPSG:4326`                                     |
| `EPSG:102100`              | Another name of `EPSG:3857`                                     |
| `EPSG:3395`                | Mercator                                                        |
| `EPSG:3832`                | Mercator with the Pacific in the middle                         |
| `EPSG:32661`, `EPSG:32761` | The poles, with the same numbers as `EPSG:5041` and `EPSG:5042` |
| `EPSG:3413`, `EPSG:3031`   | The Arctic and the Antarctic, as in the maps of NASA            |
| `EPSG:3995`                | The Arctic                                                      |
| `EPSG:5070`                | The USA                                                         |
| `EPSG:3978`                | Canada                                                          |
| `EPSG:3035`                | Europe                                                          |

- **For all others,** give the definition, such as the PROJ string on [epsg.io](https://epsg.io), or register it with `proj4.defs`.
- **Nothing is registered with proj4,** so other code that uses it does not change. What you register yourself for one of these codes goes first.
- **x grows to the right and y upwards,** also where EPSG lists the axes of a code in another order. So in degrees, x is the longitude.

`metersPerUnit` of a `Proj4Projection` is the size of a unit, such as for the scale of a map:

```ts
new Proj4Projection("EPSG:3857").metersPerUnit; // 1
new Proj4Projection("+proj=utm +zone=10 +datum=NAD83 +units=us-ft").metersPerUnit; // 0.3048006…
new Proj4Projection("EPSG:4326").metersPerUnit; // 111319.49…
```

For degrees, it is that of one at the equator, as OGC defines it, whatever the ellipsoid. How much the map itself stretches the earth, as Web Mercator does far from the equator, is not in it.

## Wrapping and the antimeridian

Projections that wrap horizontally (cylindrical and pseudo-cylindrical ones, such as Web Mercator, plate carrée, Mollweide and Robinson) repeat the world to the left and right, as a slippy map does when you pan past 180°. In them:

- Bounds may cross the antimeridian. Give `west` greater than `east`, or a longitude past ±180:

  ```ts
  const pacific = new Proj4Mapi({
    bounds: { north: 10, south: -10, west: 170, east: -170 }, // or east: 190
    width: 200,
    height: 100,
  });

  pacific.latLngAltToContainerPoint({ lat: 0, lng: 180 }); // { x: 100, y: 50 }
  pacific.latLngAltToContainerPoint({ lat: 0, lng: -175 }); // { x: 150, y: 50 }
  ```

- Each position is placed in the copy of the world nearest the viewport's centre. A point just past the antimeridian appears just beside the viewport, not a world's width away. When the viewport shows the world more than once, the copy nearest the centre is used. A point exactly on the viewport's edge stays there.

Other projections, such as polar, conic and transverse ones, do not wrap: positions are projected as proj4 returns them, and bounds that cross the antimeridian throw a `RangeError`.

MapEZ decides whether a projection wraps by checking that it maps the equator to a line with x proportional to longitude, and the other parallels to horizontal lines.

## Shapes, and many viewports

A line or polygon has to be projected as a whole. Placed one by one, positions far from the viewport can land in different copies of the world, and a polygon across the 180° line then becomes a band across the map. `projectShape` keeps it in one piece. It also projects just once, however many tiles the shape is drawn on:

```ts
import { Proj4Mapi, Proj4Projection, type ProjectedBounds } from "@mapez/mapi-proj4";

const projection = new Proj4Projection("EPSG:3857");
// Longitude, latitude, longitude, latitude and so on.
const shape = projection.projectShape([170, -10, -170, -10, -170, -20, 170, -20, 170, -10]);

function draw(context: CanvasRenderingContext2D, bbox: ProjectedBounds): void {
  const { width, height } = context.canvas;
  const mapi = new Proj4Mapi({ projectedBounds: bbox, width, height, projection });
  if (!shape) return; // The projection cannot show it.
  for (const { scaleX, offsetX, scaleY, offsetY } of mapi.placementsOf(shape.bounds, 1)) {
    context.beginPath();
    for (let i = 0; i < shape.points.length; i += 2) {
      context.lineTo(shape.points[i]! * scaleX + offsetX, shape.points[i + 1]! * scaleY + offsetY);
    }
    context.fill();
  }
}
```

- **Across the 180° line**, each position is placed the short way from the one before it. So 170 to -170 and 170 to 190 are the same 20 degrees.
- **`placementsOf`** gives one placement for each copy of the world that the shape is seen in, and none when the shape is not in the viewport. Its second argument is a margin in pixels, such as half of the width of the outline.
- **Holes** go into the same array, after the outline. `projectShape(lngLats, ringEnds)` takes the number of positions up to the end of each ring.
- **Around a pole**, data often goes along the edge of the map: to 180, -90, then to -180, -90. That is kept as it is written. In a closed ring that would only go around the earth by that, it is the short way too, such as in a sector from 170 to -170 up to the pole.
- **`isArea`** is for rings around a pole without these points, such as everything north of 70 degrees. It adds the way along the edge of the map and the pole, in projections that repeat the world:

  ```ts
  const ring = [0, 70, 90, 70, 180, 70, -90, 70, 0, 70];
  const shape = projection.projectShape(ring, undefined, undefined, { isArea: true });
  ```

  - The pole is the one on whose side the ring is.
  - The shape gets more points, and `shape.ringEnds` has where each ring ends now.
  - It is off by default, since a line around the earth has the same positions. To draw the outline without the way along the pole, project the ring as a line.
  - A hole can be around the pole too. One that crosses the 180° line in such an area is not cut there, so its part on the other side is filled.

- **`undefined`** means that the projection cannot show all of the shape, such as Antarctica on a gnomonic map of the Arctic. It has to be cut [where the map ends](#where-the-map-ends) first.

The points are 32-bit numbers, measured from the corner of the shape to stay exact.

## Where the map ends

Many projections cannot show a shape that goes over the edge of their map: Russia is torn on a map of `EPSG:32633` that shows the whole world, and the area around the south pole covers all of a map around the north pole. `edge` says where the map ends, and [`@mapez/geometry`](https://jjwtay.github.io/MapEZ/packages/geometry) cuts a shape there:

```sh
npm install @mapez/geometry
```

```ts
import { cutArea } from "@mapez/geometry";
import { Proj4Projection } from "@mapez/mapi-proj4";

const projection = new Proj4Projection("EPSG:3413");
projection.edge; // { type: "circle", center: { lng: -45, lat: 90 }, radius: 159 }

const area = { lngLats: [0, 60, 90, 60, 180, 60, -90, 60, 0, 60], ringEnds: [5] };
const parts = projection.edge ? cutArea(area, projection.edge) : [area];
const shapes = parts.map(({ lngLats, ringEnds }) => projection.projectShape(lngLats, ringEnds));
```

| `edge`                         | Projections                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| A meridian opposite the middle | Those that repeat the world, such as Web Mercator, and conic ones, Bonne and Van der Grinten         |
| A circle                       | All others: polar and other azimuthal ones, views from space, UTM, and most national grids           |
| `undefined`                    | Those that only work in a narrow strip (`+proj=tmerc +approx`), and what is no map (`+proj=geocent`) |

- **It is measured** with the projection itself, and not from a list. So it is also there for your own definitions, for WKT, and for projections that you add to proj4. This takes up to about 30 milliseconds, the first time that you ask for it.
- **The circle** is around everything that proj4 calculates right, and that the map stretches no more than 30 times as much as its middle. It reaches 90 degrees for an orthographic map, 78 for UTM, and 176 for `EPSG:3035`.
- **Some circles are small:** 10 degrees for the Czech grid, and 14 for that of New Zealand. All of the country is in it, but proj4 has no right place for what is further away.
- **If `worldWidth` has a number,** the projection repeats the world. Shapes then only have to be cut for a map that shows the world once.
- **Long lines** are curves on most of these maps. Add positions between those of a shape before you project it.
- **A pole that is infinitely far away,** such as the south pole on a conformal conic map of the United States, is drawn 5 degrees before it.
- **A rotated pole** (`+proj=ob_tran`) has an edge that is neither a meridian nor a circle. It gets the half of the earth around its middle, also if the map could show all of it.

## Many positions

`projectPositions` projects positions that do not belong together, such as weather stations, or the corners of a grid:

```ts
const projection = new Proj4Projection("EPSG:3857");
// Longitude, latitude, longitude, latitude and so on become x, y, x, y.
const points = projection.projectPositions([10, 50, -170, -20]);
```

- **The numbers** are those of `project`, and so those of proj4, to the last digit. In systems without a datum shift, it takes less time than proj4 does, since the definition is only looked at once.
- **The output** is a `Float64Array`. The second argument is an array to write into, which can be that of the positions.
- **Without a place on the map,** a position gets numbers that are not finite. So does one that is not finite itself, for which `project` throws the `TypeError` of proj4.
- **Lines and areas** need [`projectShape`](#shapes-and-many-viewports), which keeps their positions together across the 180° line.

## Back to degrees

`Proj4Projection` also finds the place of a point, given in the units of the projection:

```ts
const polar = new Proj4Projection("EPSG:5041");
polar.unproject({ x: 2_000_000, y: 1_000_000 }); // { lat: 81.01…, lng: 0 }

const mollweide = new Proj4Projection("+proj=moll +datum=WGS84");
mollweide.unproject({ x: 17_000_000, y: 8_000_000 }); // undefined: beside the map
```

`unprojectPositions` does it for many points, such as those of a shapefile. The definition is then the text of its `.prj`:

```ts
const projection = new Proj4Projection(prj);
// x, y, x, y and so on become longitude, latitude, longitude, latitude.
projection.unprojectPositions(points, points, { check: false });
```

- **Nowhere on the earth** is `undefined` for one point, and a pair of `NaN` for many. No point throws.
- **The check:** proj4 gives a place at the edge of the map for many points that are beside it. So each place is projected again, and has to be within 10 meters of the point. `check: false` leaves that out, which saves up to half of the time. It is for points that are known to be on the earth.
- **The longitude** is always from -180 to 180. A point in the next copy of the world gets -170, and not 190.
- **At the 180° line**, 180 and -180 are the same point in polar and conic projections, so either of them can come back. Keep that in mind for shapes that touch the line.
- **The output** is a `Float64Array`. The second argument is an array to write into, which can be that of the points.

## Errors

The constructor and `setViewport` throw:

- a `RangeError` for an invalid `width` or `height`, `north` not greater than `south`, `east` equal to `west`, bounds that cross the antimeridian in a projection that does not wrap, or bounds the projection cannot represent (such as the poles in Web Mercator);
- an `Error` for a projection that is neither [one of these systems](#systems) nor anything proj4 recognises.

A failed `setViewport` keeps the previous viewport. Altitude is ignored.

A position that the projection has no place for does not throw: its `x` and `y` are not finite. That is so for the far side of the earth in an orthographic, geostationary, gnomonic (`gnom`) or satellite (`tpers`) projection, and for a place that is infinitely far away in an oblique Mercator one (`omerc`).
