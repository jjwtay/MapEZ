# A map server in the browser, with editing

A test, not a package to install. A web worker stores the 4,596 provinces and 7,342 cities of
[Natural Earth](https://www.naturalearthdata.com/), which is in the public domain. WMS draws them on a
map of `@mapez/leaflet-wc`, and WFS finds and edits them. There is no server but the worker.

It needs a checkout of [map-worker](https://github.com/jjwtay/map-worker) beside this repository, with
`packages/wfs` and `packages/features`, since these are not on npm yet. `MAP_WORKER` can have the path of
another folder. Get the data first, which downloads about 46 MB:

```sh
npm run data -w @mapez/demo-wfs-editing
npm run demo -w @mapez/demo-wfs-editing
```

It runs on <http://localhost:5175>, so it can run beside the other demos. `demo:build` and `demo:check`
(the types) need `npm run build` in map-worker first.

## What to try

- **Click on a province, and drag a white handle.** The border of its neighbours moves too, in one
  transaction. Only the tiles in that area are drawn again. Zoom in when there are no handles.
- **Add a city with many people.** It is on the map and in the list at once.
- **Draw an area,** change its name, and load the page again. It is still there.
- **Search for a city.** That looks through all of them, not only those on the map.

The list at the bottom shows what the page asked the worker for.

## How it works

- `app/src/map-server.ts`: the worker, with the plugin of `@map-worker/features`, WMS and WFS.
- `<leaflet-wms-worker-layer>` in `index.html`: shows the tiles, and asks for those that are outdated
  again. The code for editing never tells it to.
- `app/src/selection-view.ts`: the outline and the handles, which are elements of `leaflet-wc`. They are
  all that the page draws itself, also while a handle is dragged.
- `app/src/main.ts`: the panel, with the requests of WFS.

## Limits

- Corners can be moved, but not added or removed.
- One tab at a time can have the saved features. A second one says so.
- Neighbours only move along where they have exactly the same corner.
