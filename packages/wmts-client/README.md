# @mapez/wmts-client

Finds the tiles of a WMTS server that fit to a map, and asks the server what is at a place. It knows no map library, so it works with Leaflet, CesiumJS and any other. It is based on [`wmts-ts`](https://www.npmjs.com/package/@wmts-ts/parser).

For Leaflet, [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc) has elements that do all of this.

## Install

```sh
npm install @mapez/wmts-client @mapez/client-core
```

## Find the tiles

Say where the server is, which layer, and what the grid of your map is. The rest is in the description that each WMTS has of itself:

```ts
import { WEB_MERCATOR } from "@mapez/client-core";
import { chooseTiles, loadCapabilities } from "@mapez/wmts-client";

const capabilities = await loadCapabilities(
  "https://wmts.geo.admin.ch/EPSG/3857/1.0.0/WMTSCapabilities.xml",
);
const tiles = chooseTiles(capabilities, WEB_MERCATOR, { layer: "ch.swisstopo.pixelkarte-farbe" });

tiles.minZoom; // the first zoom of the map that has tiles
tiles.maxZoom; // the last one
tiles.tileSize; // [256, 256]
tiles.bounds; // [west, south, east, north] in degrees, if the server says it
tiles.urlOf({ x: 133, y: 90, z: 8 }); // the address of an image, or undefined where there is none
```

`style`, `format`, `matrixSet`, `dimensions` and `params` choose something else than what the server has first.

Some map libraries can show tiles of several grids. Give them all, as in `chooseTiles(capabilities, [DEGREES, WEB_MERCATOR], { layer })`. The tiles are then those with the most zooms, and `tiles.map` is the grid that they fit to.

- **The server has to allow other origins to read its description.** If it does not, put a copy on your own server.
- **The description is loaded once** for all who have it at the same time. Keep the promise of `loadCapabilities` for as long as you need it.
- **Nothing fits** when the server has no tiles in the reference system of the map, or only for other zooms. The error then says what it has. `mapGrid` of [`@mapez/client-core`](https://jjwtay.github.io/MapEZ/packages/client-core) describes maps with other grids.

## Ask about a place

`askWMTS` asks about a place in a tile, as parts of its width and its height:

```ts
import { askWMTS } from "@mapez/wmts-client";

const asking = askWMTS(tiles, { x: 133, y: 90, z: 8 }, [0.5, 0.25]);
if (asking) {
  for (const { properties } of await asking) {
    console.log(properties);
  }
}
```

It gives `undefined` at once when the layer has no tile there, or when the server cannot say what is where. Many servers only have images. Some of them have a WMS with the same layers, which [`@mapez/wms-client`](https://jjwtay.github.io/MapEZ/packages/wms-client) can ask.

By default, it asks for JSON if the server has some. For GML, take `readGml` of `@mapez/wms-client/gml` as `readInfo`.
