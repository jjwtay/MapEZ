# A map server in the browser, with editing

A test, not a package to install. A web worker stores the 4,596 provinces and 7,342 cities of
[Natural Earth](https://www.naturalearthdata.com/), which is in the public domain. WMS draws them on a
map of `@mapez/leaflet-wc`, and WFS finds and edits them. There is no server but the worker.

The districts of the world can be shown too, to put it under load: 65,389 polygons with 13 million points,
which the worker draws in full detail. They are only drawn, and cannot be edited.

Get the data first, which downloads about 46 MB:

```sh
npm run data -w @mapez/demo-wfs-editing
npm run demo -w @mapez/demo-wfs-editing
```

The districts are a file of 107 MB from [geoBoundaries](https://www.geoboundaries.org/) (CC BY 4.0 and
ODbL). `npm run data -w @mapez/demo-polygons-plugin` makes it, and this copies it here:

```sh
npm run data:districts -w @mapez/demo-wfs-editing
```

It runs on <http://localhost:5175>, so it can run beside the other demos.

## What to try

- **Click on a province, and drag a white handle.** The border of its neighbours moves too, in one
  transaction. Only the tiles in that area are drawn again. Zoom in when there are no handles.
- **Add a city with many people.** It is on the map and in the list at once.
- **Draw an area,** change its name, and load the page again. It is still there.
- **Zoom out.** Only the 500 cities with more than a million people are left, the largest with larger dots. The list
  still has all of them, since it comes from WFS. All are drawn from zoom 5 on.
- **Show the districts,** and keep editing on top of them. A click also tells the name of the district.
- **Search for a city.** That looks through all of them, not only those on the map.

The list at the bottom shows what the page asked the worker for.

## How it works

- `app/src/map-server.ts`: the worker, with the plugin of `@map-worker/features`, WMS and WFS. The
  districts come from `@mapez/demo-polygons-plugin`, which only WMS gets.
- `<leaflet-wms-worker-layer>` in `index.html`: shows the tiles, and asks for those that are outdated
  again. The code for editing never tells it to.
- `app/src/selection-view.ts`: the outline and the handles, which are elements of `leaflet-wc`. They are
  all that the page draws itself, also while a handle is dragged.
- `app/src/main.ts`: the panel, with the requests of WFS.

## Limits

- Corners can be moved, but not added or removed.
- One tab at a time can have the saved features. A second one says so.
- Neighbours only move along where they have exactly the same corner.

## Measured

With the districts, on a map of 1200 by 800 pixels, on one computer:

|                                               | Chromium | Firefox |
| --------------------------------------------- | -------- | ------- |
| Until the districts are on the map            | 2.2 s    | 4.1 s   |
| A corner is moved, until all tiles are right  | 0.1 s    | 0.2 s   |
| The longest pause of the page after the start | 32 ms    | 82 ms   |

The first of these is without a download over the internet.
