# @mapez/wms-client

Asks a WMS server what is at a place, and has the answer as a list of features. It knows no map library, so it works with Leaflet, CesiumJS and any other. The requests are made by [`wms-ts`](https://www.npmjs.com/package/@wms-ts/request), which can also make those for images.

For Leaflet, [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc) has elements that do all of this.

## Install

```sh
npm install @mapez/wms-client @mapez/client-core
```

## Ask about a place

```ts
import { imageAround, pointIn } from "@mapez/client-core";
import { askWMS } from "@mapez/wms-client";

const crs = "EPSG:3857";
const point = pointIn(crs, { lat: 46.66, lng: 10.17 });
const place = imageAround({ crs, point, resolution: 100 });

const features = await askWMS("https://wms.geo.admin.ch/", place, {
  layers: ["ch.bafu.schutzgebiete-paerke_nationaler_bedeutung"],
});
for (const { layer, properties } of features) {
  console.log(layer, properties);
}
```

`resolution` is how many units of the reference system a pixel of your map has. Servers look for features that are a few pixels from the place.

| Option         | Default            |                                                                  |
| -------------- | ------------------ | ---------------------------------------------------------------- |
| `layers`       |                    | The names of the layers                                          |
| `queryLayers`  | All of `layers`    | The names of the layers to ask about                             |
| `infoFormat`   | `application/json` | The format of the answer. Without a `readInfo`, it is GeoJSON    |
| `featureCount` | 10                 | How many features to ask for at most                             |
| `version`      | `1.1.1`            | The version of WMS                                               |
| `params`       |                    | Other parameters, such as `TIME` or `CQL_FILTER`                 |
| `readInfo`     |                    | Reads an answer in another format                                |
| `init`         |                    | As for `fetch`, such as a `signal` to stop it, and `credentials` |

The server has to allow requests from other origins. The promise is rejected when it does not, or when the server has an error.

## Ask about an image

When your map shows an image of the server, `askWMSImage` asks about a place in it. It takes all that is in its address, such as the time and the styles:

```ts
import { askWMSImage } from "@mapez/wms-client";

image.addEventListener("click", async (event) => {
  const { left, top, width, height } = image.getBoundingClientRect();
  const at = [(event.clientX - left) / width, (event.clientY - top) / height] as const;
  const features = await askWMSImage(image.src, at);
});
```

## Servers without GeoJSON

`readGml` reads GML, and the XML of ArcGIS Server. It is in a module of its own, since not every app needs the parser:

```ts
import { askWMS } from "@mapez/wms-client";
import { readGml } from "@mapez/wms-client/gml";

const features = await askWMS(url, place, {
  layers: ["roads"],
  infoFormat: "application/vnd.ogc.gml", // one that the server has
  readInfo: readGml,
});
```

For any other format, `readInfo` is a function of your own, which gives a list of features. An empty list is none.
