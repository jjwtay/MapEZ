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

| Option       | Type                            | Description                                                                                 |
| ------------ | ------------------------------- | ------------------------------------------------------------------------------------------- |
| `bounds`     | `{ north, south, east, west }`  | The area shown, in WGS 84 degrees. `north > south`; `west > east` crosses the antimeridian. |
| `width`      | `number`                        | Container width in pixels, greater than 0.                                                  |
| `height`     | `number`                        | Container height in pixels, greater than 0.                                                 |
| `projection` | `string`, default `"EPSG:3857"` | Any definition proj4 accepts: a registered code, a PROJ string or WKT.                      |

The bounds' four corners are projected and their bounding box is stretched to fill the container, so in cylindrical projections such as Web Mercator the north-west corner lands at `(0, 0)` and the south-east corner at `(width, height)`.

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

MapEZ decides whether a projection wraps by checking that it maps the equator to a horizontal line with x proportional to longitude.

## Errors

The constructor and `setViewport` throw:

- a `RangeError` for an invalid `width` or `height`, `north` not greater than `south`, `east` equal to `west`, bounds that cross the antimeridian in a projection that does not wrap, or bounds the projection cannot represent (such as the poles in Web Mercator);
- an `Error` for a projection proj4 does not recognise.

A failed `setViewport` keeps the previous viewport. Altitude is ignored.
