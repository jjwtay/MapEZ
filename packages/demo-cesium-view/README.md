# KML in 3D on a canvas over Cesium

A test, not a package to install. A worker reads KML files with `@kml-ts/parser` and draws their
polygons, with their heights, on one canvas as large as the screen. The canvas lies over a Cesium
map and does not react to the pointer.

```bash
npm run demo -w @mapez/demo-cesium-view
```

It runs on <http://localhost:5174>, so it can run beside the demo of `leaflet-wc`.

## How it works

`@map-worker/core` is used as it is published. All that is new is in this folder. The code is in
`app`, and not in `src`, to keep the demo out of the type check that `npm test` does for all packages.

- `app/src/view-protocol.ts` and `app/src/view-server.ts`: a protocol for images of the whole screen. The
  half on the page sends the camera as a message to the layer plugins that were added to it, and
  then asks for the image. These images are never cached.
- `app/src/kml-plugin.ts`: the layer plugin. It keeps the last camera, and finds the pixels with
  `@mapez/mapi-cesium-worker`.
- `app/src/internal/scene.ts`: leaves out what is behind the horizon, cuts what is partly behind the
  camera, and sorts the faces from far to near.
- `app/src/view-overlay.ts`: hides the canvas while the camera moves, and draws it again when it has
  been still for 150 ms.

## Limits

- The canvas is always on top: terrain, buildings and models of Cesium never hide a polygon.
- There is no terrain, so heights above the ground and above the sea are both taken as heights above
  the ellipsoid.
- Whole faces are sorted by their middle. Faces that cross each other, or a large one beside a small
  one, can be painted in the wrong order.
- Edges are straight on the screen, so a very long one does not follow the curve of the earth.

## Files

`npm run kml -w @mapez/demo-cesium-view` writes `airspace.kml` and `storms.kml`, which are made up.
`google-samples.kml` is a sample of Google's, with its license beside it.
