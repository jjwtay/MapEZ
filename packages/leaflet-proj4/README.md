# @mapez/leaflet-proj4

[Leaflet 2](https://leafletjs.com/) maps in any projection that [proj4js](https://github.com/proj4js/proj4js) knows: polar maps, national grids and more. It does for Leaflet 2 what the CRSs of [Proj4Leaflet](https://github.com/kartena/Proj4Leaflet) do for Leaflet 1.

## Install

```sh
npm install @mapez/leaflet-proj4 leaflet@^2.0.0-beta.6 proj4
```

`leaflet` and `proj4` are peer dependencies, so your application has one copy of each. Leaflet 1 is not supported.

## Usage

`createProj4CRS` makes a CRS for the `crs` option of a map. This is the Arctic, with the satellite images of NASA:

```ts
import { createProj4CRS } from "@mapez/leaflet-proj4";
import { LeafletMap, WMSTileLayer } from "leaflet";

const crs = createProj4CRS("EPSG:3413", {
  definition: "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs",
  bounds: [
    [-4194304, -4194304],
    [4194304, 4194304],
  ],
});

const map = new LeafletMap("map", { crs, center: [90, 0], zoom: 1 });
new WMSTileLayer("https://gibs.earthdata.nasa.gov/wms/epsg3413/best/wms.cgi", {
  layers: "BlueMarble_NextGeneration",
  version: "1.3.0",
}).addTo(map);
```

With [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc), set it as a property: `document.querySelector("leaflet-map").crs = crs`.

[epsg.io](https://epsg.io) has the definition of each code, and the area where it is used.

## Options

Give either `bounds` or an `area`. The rest is optional.

| Option        | Type                           | Description                                                                                                                                                                    |
| ------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bounds`      | `[[minX, minY], [maxX, maxY]]` | The box of the map, in the units of the projection. No tiles are loaded outside of it.                                                                                         |
| `area`        | `{ west, south, east, north }` | The area of the map in degrees instead, from which the bounds are measured. They can be a little too small, so use `bounds` to match the tiles of a service.                   |
| `definition`  | `string`                       | The projection, as a PROJ string or WKT. It is not registered with proj4. Without it, proj4 has to know the code: a few are built in, and `proj4.defs` adds others.            |
| `resolutions` | `number[]`                     | Units of the projection per pixel at each zoom level, from the largest to the smallest. By default the bounds fit on one tile of 256 pixels at zoom 0, and each level doubles. |
| `origin`      | `[x, y]`                       | The top left corner of the tile at column 0 and row 0. By default that of the bounds.                                                                                          |

For the tiles of a WMTS or XYZ service, take `resolutions` and `origin` from the service. A WMS server draws any box, so it works with the defaults.

## Good to know

- **Codes can be long.** `urn:ogc:def:crs:EPSG::3413` and `http://www.opengis.net/def/crs/EPSG/0/3413`, as in the documents of OGC services, become `EPSG:3413`.
- **The world is shown once.** The map does not repeat it to the left and right, as the web mercator maps of Leaflet do.
- **Off the edge of the earth**, where proj4 has no answer and Leaflet would throw an error, you get the last place on the way there from the middle of the map. So a map can be panned past the edge, and a line to a place that is not on the map ends at the edge. The far side of the earth is there too, on maps that show one side of it: orthographic, geostationary, gnomonic (`gnom`) and from a satellite (`tpers`).
- **Boxes in degrees do not fit a polar map.** That is how Leaflet works: `fitBounds`, `getBounds` and `ImageOverlay` only look at two corners of a box. Use `setView` with a center and a zoom instead.
- **Lines are straight on the map** between their points. Add points to a long one that has to follow a parallel.

## Coming from Proj4Leaflet

| Proj4Leaflet                                        | Here                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------- |
| `new L.Proj.CRS(code, definition, options)`         | `createProj4CRS(code, { definition, ...options })`                        |
| `bounds: L.bounds(min, max)`, which can be left out | `bounds: [min, max]` or an `area`, which cannot                           |
| `resolutions`                                       | The same. They can be left out, and zoom levels go on after the last one. |
| `scales`                                            | `resolutions`, which are `1 / scale`                                      |
| `origin`                                            | The same                                                                  |
| `transformation`                                    | `origin`                                                                  |
| `L.Proj.GeoJSON`, `L.Proj.ImageOverlay`             | Not included                                                              |

## Errors

`createProj4CRS` throws:

- an `Error` for a code that proj4 does not know, or a definition that it cannot read;
- a `TypeError` for both `bounds` and an `area`, or neither;
- a `RangeError` for bounds that are empty or whose middle is not on the earth, an `area` that the projection cannot show (such as the poles in web mercator), or `resolutions` that do not go from the largest to the smallest.
