/** The server in the web worker: features with WMS and WFS on them, and districts with only WMS. */
import { MapWorker } from "@map-worker/core";
import { deleteSavedFeatures, features } from "@map-worker/features";
import { wfs, type WfsClient } from "@map-worker/wfs";
import { wms, type WmsClient } from "@map-worker/wms";
import type { PolygonsContract, PolygonStats } from "@mapez/demo-polygons-plugin";

/** What the edits are saved under in this browser. */
const persist = "mapez-wfs-editing";
/** The scale from which all cities are drawn, and not only the large ones: that of zoom 5. */
const ALL_CITIES = 20_000_000;
const dataUrl = (name: string): URL => new URL(`./data/${name}.geojson`, document.baseURI);

export interface MapServer {
  readonly maps: WmsClient;
  readonly client: WfsClient;
  /** Loads the districts of the world, 107 MB, and adds them to WMS as the layer `districts`. */
  readonly addDistricts: () => Promise<() => Promise<PolygonStats>>;
  /** Deletes what was saved. The server is gone then, so the page has to be loaded again. */
  readonly reset: () => Promise<void>;
}

export async function startMapServer(onError: (error: unknown) => void): Promise<MapServer> {
  const worker = new MapWorker();
  worker.on("error", onError);
  const world = await worker.use(
    features({
      url: import.meta.env.VITE_FEATURES_PLUGIN,
      persist,
      layers: [
        {
          name: "provinces",
          data: dataUrl("provinces"),
          fields: [
            { name: "name", type: "string" },
            { name: "country", type: "string" },
            { name: "kind", type: "string" },
          ],
          style: { fill: "#2a9d8f40", stroke: "#1d5c63", strokeWidth: 1 },
        },
        {
          name: "cities",
          data: dataUrl("cities"),
          fields: [
            { name: "name", type: "string" },
            { name: "country", type: "string" },
            { name: "people", type: "integer" },
          ],
          style: { fill: "#e76f51", stroke: "white", strokeWidth: 1.5, pointRadius: 5 },
          // All 7,342 would cover the map of the world. WFS still finds each of them.
          rules: [
            { filter: { op: ">", field: "people", value: 5_000_000 }, style: { pointRadius: 8 } },
            { filter: { op: ">", field: "people", value: 1_000_000 } },
            { maxScaleDenominator: ALL_CITIES },
          ],
        },
      ],
    }),
  );
  const maps = await worker.addProtocol(wms());
  const client = await worker.addProtocol(wfs());
  await maps.addLayers(world);
  await client.addLayers(world);
  return {
    maps,
    client,
    async addDistricts() {
      const districts = await worker.addPlugin<PolygonsContract>({
        url: import.meta.env.VITE_POLYGONS_PLUGIN,
        options: {
          name: "districts",
          source: new URL("./data/districts.bin", document.baseURI).href,
          projections: { "EPSG:3857": "EPSG:3857" },
        },
      });
      await maps.addLayers(districts);
      return () => districts.request({ type: "polygons:stats" });
    },
    async reset() {
      // Only then nobody has the features any more.
      await world.remove();
      await deleteSavedFeatures(persist);
    },
  };
}
