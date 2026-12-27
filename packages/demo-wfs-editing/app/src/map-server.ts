/** The server in the web worker: one store of features, with WMS and WFS on it. */
import { MapWorker } from "@map-worker/core";
import { deleteSavedFeatures, features } from "@map-worker/features";
import { wfs, type WfsClient } from "@map-worker/wfs";
import { wms, type WmsClient } from "@map-worker/wms";

/** What the edits are saved under in this browser. */
const persist = "mapez-wfs-editing";
const dataUrl = (name: string): URL => new URL(`./data/${name}.geojson`, document.baseURI);

export interface MapServer {
  readonly maps: WmsClient;
  readonly client: WfsClient;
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
    async reset() {
      // Only then nobody has the features any more.
      await world.remove();
      await deleteSavedFeatures(persist);
    },
  };
}
