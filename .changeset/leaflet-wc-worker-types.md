---
"@mapez/leaflet-wc": patch
---

A TypeScript app that uses `@mapez/leaflet-wc` without the optional `@map-worker/wms` and `@map-worker/wmts` compiles now, also without `skipLibCheck`. Before, the types of the package needed them, and `@map-worker/core` too.

`WMSWorkerLayerClient`, `WMTSWorkerLayerClient` and `WMSWorkerPointMap` are now types of this package, with just what the layers use. The clients of `@map-worker/*` fit as before, and so does what `mapAt` gives for `getFeatureInfo`. If you read the client back from an element to ask it for more, such as a `time`, use your own variable of the client in place of `element.client`.
