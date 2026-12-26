# @mapez/demo-reports-plugin

**Temporary:** a proof of concept, which is not published. It is a plugin of `@wms-ts/worker` for the page `reports.html` of the demo of [`@mapez/leaflet-wc`](../leaflet-wc).

It draws each report as a square of 10 × 10 pixels in its own color, and gives the report back when its square is asked for.

```ts
import type { ReportsContract } from "@mapez/demo-reports-plugin";

const reports = await client.addLayer<ReportsContract>({ url, options: { name: "reports" } });
reports.send({
  type: "reports:add",
  report: { lat: 48, lng: 9, color: "#ff0000", timestamp: Date.now() },
});
reports.send({ type: "reports:add-many", reports: many }); // one redraw for all of them
reports.send({ type: "reports:clear" });
const { answers } = await reports.getFeatureInfo({ ...map, infoFormat: "application/json", i, j });
answers[0]?.content; // the report, or nothing
```

`url` is that of this module. It draws in `EPSG:3857` only.

A square covers more of the map the further out the map is zoomed. The plugin notes the smallest scale that it has drawn, and invalidates as much as a square covers there. Zoomed in, that is more than needed, so a few tiles are drawn again without a change.
