# @mapez/mapi-leaflet

A `Mapi` implementation backed by a [Leaflet](https://leafletjs.com/) map.

## Install

```sh
npm install @mapez/mapi-leaflet leaflet
```

`leaflet` (1.9 or later) is a peer dependency.

## Usage

```ts
import * as L from "leaflet";
import { LeafletMapi } from "@mapez/mapi-leaflet";

const map = L.map("map", { center: [51.5074, -0.1278], zoom: 10 });
const mapi = new LeafletMapi(map);

mapi.latLngAltToContainerPoint({ lat: 51.5074, lng: -0.1278 });
```

- Each call uses the map's current view, so one `LeafletMapi` stays correct as the map pans and zooms.
- The result is the same as Leaflet's `map.latLngToContainerPoint`. Altitude does not affect it.
- `latLngAltToContainerPoint` is bound to the instance, so you can pass it around as a plain function.
