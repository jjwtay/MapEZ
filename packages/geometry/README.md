# @mapez/geometry

Lines and areas in degrees: across 180 degrees, around the poles, and cut where a map ends. It has no dependencies, and needs no projection.

## Install

```sh
npm install @mapez/geometry
```

## Which function

| Function      | What it does                                                        | Use it for                                 |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------ |
| `unwrapRings` | Lets longitudes go on past 180 degrees, instead of jumping to -180  | Maps that repeat the world                 |
| `aroundPoles` | Adds the way along the edge of the map to an area with a pole in it | Maps that repeat the world                 |
| `cutLines`    | Cuts lines where the map ends: at a meridian or a circle            | GeoJSON, and maps that show the world once |
| `cutArea`     | Cuts an area with its holes where the map ends, into one or more    | GeoJSON, and maps that show the world once |

A map that repeats the world to the left and right, such as one of Leaflet, does not need shapes to be cut. GeoJSON does: it wants none across 180 degrees ([RFC 7946](https://datatracker.ietf.org/doc/html/rfc7946#section-3.1.9)).

## Shapes

All functions take the same: the positions of all lines or rings in one list, and where each of them ends.

```ts
const area = {
  // Longitude, latitude, longitude, latitude and so on.
  lngLats: [170, 0, -170, 0, -170, 10, 170, 10, 170, 0],
  // The number of positions up to the end of each ring.
  ringEnds: [5],
};
```

- **An area** has its outline first, and then its holes. Its rings can go in any direction. Several areas need a call for each.
- **Each position is the short way** from the one before it. So 170 to -170 and 170 to 190 are the same 20 degrees.
- **A step along a pole** is taken as it is written, since data often goes along the edge of the map there: from 180, -90 to -180, -90.
- **A band around the earth** can have corners at 180 and -180 only, such as the box from -180, -60 to 180, 60.

## Cutting an area

```ts
import { cutArea } from "@mapez/geometry";

const parts = cutArea(area);
parts.length; // 2
parts[0].lngLats; // -180, 0, -170, 0, -170, 10, -180, 10, -180, 0
parts[1].lngLats; // 180, 10, 170, 10, 170, 0, 180, 0, 180, 10
```

- **Each part is a polygon** as GeoJSON wants it: closed, with the outline counterclockwise and its holes clockwise.
- **Holes** are cut too, and each part has those that are in it.
- **Around a pole**, a ring gets the way along the edge of the map and the pole. The pole is the one on whose side the ring is.
- **Somewhere else:** `cutArea(area, { type: "meridian", longitude: -30 })` is for a map with 150 degrees in its middle. The longitudes then are from -30 to 330.
- **A tiny bit beside the edge** is on it: 180.00000000000009 is 180. That is so for up to a millionth of a degree, a tenth of a meter.

### At a circle

Some maps end at a circle, such as one that shows the earth from space: only half of it can be seen. Others show places far away from their middle very large, or not at all.

```ts
import { type CircleEdge, cutArea } from "@mapez/geometry";

const horizon: CircleEdge = { type: "circle", center: { lng: -100, lat: 40 }, radius: 90 };
const visible = cutArea(area, horizon);
```

- **For a projection of proj4js,** `edge` of a `Proj4Projection` from [`@mapez/mapi-proj4`](https://jjwtay.github.io/MapEZ/packages/mapi-proj4#where-the-map-ends) says where its map ends, whether at a meridian or a circle.
- **`radius`** is in degrees along the earth, more than 0 and less than 180. A degree is about 111 kilometers.
- **Only what is inside** is in the result. It is empty if no part of the area is, and `cutLines` works the same way.
- **Along the circle**, there is a position each degree, and more of them close to a pole. An area around all of the circle becomes the circle.
- **Longitudes go on past 180 degrees** instead of jumping, and are near those of the middle. The result is for a projection, not for GeoJSON.
- **A pole in the circle** is a place like any other. A ring around it stays as it is, and ends 360 degrees from where it began.
- **What is a hole** is as on the map: on one around the south pole, the border of an area around the north pole is a hole, and the circle its outline.

Between two positions, lines are straight in degrees, as in GeoJSON. In most projections with such an edge they are curves, so long ones need more positions before they are projected.

### The outline

Where an area is cut, there is no border. `cuts` has a number for each position: `1` if the edge from there to the next position is only there because the map ends, or is along a pole.

```ts
for (const { lngLats, ringEnds, cuts } of cutArea(area)) {
  let start = 0;
  for (const end of ringEnds) {
    for (let i = start; i + 1 < end; i += 1) {
      if (cuts[i] === 0) {
        drawLine(lngLats[2 * i], lngLats[2 * i + 1], lngLats[2 * i + 2], lngLats[2 * i + 3]);
      }
    }
    start = end;
  }
}
```

`cutLines(area)` gives the same outline as lines.

A border at the edge of the map stays one. That is also so for an area that a file has cut at 180 degrees already: its edges there have no mark.

## On maps that repeat the world

```ts
import { aroundPoles, unwrapRings } from "@mapez/geometry";

const lngLats = unwrapRings(area); // 170, 0, 190, 0, 190, 10, 170, 10, 170, 0
const filled = aroundPoles({ ...area, lngLats }) ?? { ...area, lngLats };
```

- **`unwrapRings`** can write into an array of yours, and puts holes where their outline is.
- **`aroundPoles`** gives `undefined` for most areas, since they have no pole in them. For others, it is the area with a way along the edge of the map. Its second argument is for maps that end at another longitude than 180, or where a line in degrees is not a straight one.

`projectShape` of [`@mapez/mapi-proj4`](https://jjwtay.github.io/MapEZ/packages/mapi-proj4) does both of them, and projects the shape.
