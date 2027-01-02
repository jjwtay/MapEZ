<h1 align="center">
  <!-- One image with its own background, so it suits any theme: GitHub can pick <picture>
       sources by the color scheme of the system, which can differ from the GitHub theme. -->
  <img src="docs/public/logo-banner.svg" alt="MapEZ" height="120">
</h1>

**[Documentation](https://jjwtay.github.io/MapEZ/)**: guides, package pages, the API reference and the [changelog](https://jjwtay.github.io/MapEZ/changelog).

One interface for turning latitude, longitude and altitude into pixel positions, whichever map library you use.

Write overlay, marker and label code once against the `Mapi` interface from `@mapez/mapi`, then plug in an implementation:

| Package                                                    | Class              | Use it when                                                   |
| ---------------------------------------------------------- | ------------------ | ------------------------------------------------------------- |
| [`@mapez/mapi`](packages/mapi)                             | `Mapi` (interface) | You write code that should work with any map                  |
| [`@mapez/mapi-proj4`](packages/mapi-proj4)                 | `Proj4Mapi`        | You know the viewport's bounds and size, with no map library  |
| [`@mapez/mapi-leaflet`](packages/mapi-leaflet)             | `LeafletMapi`      | You have a Leaflet 2 map                                      |
| [`@mapez/mapi-cesium`](packages/mapi-cesium)               | `CesiumMapi`       | You have a CesiumJS viewer on the main thread                 |
| [`@mapez/mapi-cesium-worker`](packages/mapi-cesium-worker) | `CesiumWorkerMapi` | You want to project for a CesiumJS camera inside a web worker |

MapEZ also includes [`@mapez/leaflet-wc`](packages/leaflet-wc): web components for Leaflet 2, so you can build a map in HTML with `<leaflet-map>`, `<leaflet-pane>` layer elements such as `<leaflet-tile-layer>` and controls such as `<leaflet-scale-control>`, all reacting to attribute and property changes.

[`@mapez/cesium-wc`](packages/cesium-wc) does the same for CesiumJS, with `<cesium-map>` for the globe, and layer elements for tiles, WMS, WMTS and ArcGIS on it, also for features that the browser draws, and markers and popups.

[`@mapez/cesium-overlay`](packages/cesium-overlay) puts a canvas over a CesiumJS viewer, hides it while the camera moves and has it drawn again when it stops.

[`@mapez/leaflet-proj4`](packages/leaflet-proj4) shows Leaflet 2 maps in any projection that proj4js knows, such as polar maps and national grids.

[`@mapez/geometry`](packages/geometry) takes lines and areas in degrees across 180 degrees and around the poles, and cuts them where a map ends, such as for GeoJSON.

Four packages talk to map servers, and work with any map library:

| Package                                          | Use it for                                                           |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| [`@mapez/wms-client`](packages/wms-client)       | The images of a WMS, and asking what is at a place                   |
| [`@mapez/wmts-client`](packages/wmts-client)     | The tiles of a WMTS that fit to a map, and asking what is at a place |
| [`@mapez/arcgis-client`](packages/arcgis-client) | Services of ArcGIS: images, tiles, features, questions and logins    |
| [`@mapez/client-core`](packages/client-core)     | What the three share: features, places and grids                     |

[`@mapez/feature-canvas`](packages/feature-canvas) draws points, lines and areas on a canvas over any map, and says which one is under the pointer.

[`@mapez/interactions`](packages/interactions) gives each click on a map to the topmost layer that has something there, also when layers ask a server first. It works with any map library.

[`@mapez/element-core`](packages/element-core) is the base of our web components, for writing elements for another library.

```ts
import type { Mapi } from "@mapez/mapi";
import { LeafletMapi } from "@mapez/mapi-leaflet";

function placeMarker(mapi: Mapi, marker: HTMLElement): void {
  const { x, y } = mapi.latLngAltToContainerPoint({ lat: 51.5074, lng: -0.1278 });
  marker.style.transform = `translate(${x}px, ${y}px)`;
}

placeMarker(new LeafletMapi(map), marker);
```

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
npm run demo -w @mapez/leaflet-wc   # run the leaflet-wc demo page
npm run demo -w @mapez/leaflet-proj4   # run the demo of polar maps
```

`npm run check` runs all of these checks at once, and builds the documentation site. GitHub runs the same checks for each pull request.

## Releases

All packages have the same version, and are released together with [changesets](https://github.com/changesets/changesets): describe a change with `npm run changeset`, and commit the file that it writes. `npm run version` then raises the versions and writes the changelogs of the packages and [CHANGELOG.md](CHANGELOG.md), which has all changes in one list, and `npm run release` runs all checks and publishes the packages to npm.

## License

[MIT](LICENSE)
