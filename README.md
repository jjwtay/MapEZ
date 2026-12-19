# MapEZ

One interface for turning latitude, longitude and altitude into pixel positions, whichever map library you use.

Write overlay, marker and label code once against the `Mapi` interface from `@mapez/mapi`, then plug in an implementation:

| Package                                                    | Class              | Use it when                                                   |
| ---------------------------------------------------------- | ------------------ | ------------------------------------------------------------- |
| [`@mapez/mapi`](packages/mapi)                             | `Mapi` (interface) | You write code that should work with any map                  |
| [`@mapez/mapi-proj4`](packages/mapi-proj4)                 | `Proj4Mapi`        | You know the viewport's bounds and size, with no map library  |
| [`@mapez/mapi-leaflet`](packages/mapi-leaflet)             | `LeafletMapi`      | You have a Leaflet map                                        |
| [`@mapez/mapi-cesium`](packages/mapi-cesium)               | `CesiumMapi`       | You have a CesiumJS viewer on the main thread                 |
| [`@mapez/mapi-cesium-worker`](packages/mapi-cesium-worker) | `CesiumWorkerMapi` | You want to project for a CesiumJS camera inside a web worker |

```ts
import type { Mapi } from "@mapez/mapi";
import { LeafletMapi } from "@mapez/mapi-leaflet";

function placeMarker(mapi: Mapi, marker: HTMLElement): void {
  const { x, y } = mapi.latLngAltToContainerPoint({ lat: 51.5074, lng: -0.1278 });
  marker.style.transform = `translate(${x}px, ${y}px)`;
}

placeMarker(new LeafletMapi(map), marker);
```

Documentation: <https://jjwtay.github.io/MapEZ/>

## Development

Requires Node.js 22 or later. See [AGENTS.md](AGENTS.md) for the workflow and conventions.

```sh
npm install
npm test            # Vitest, including type-level tests
npx oxlint          # lint
npx oxfmt --check   # formatting
npm run typecheck
npm run build
npm run docs:dev    # preview the documentation site
```
