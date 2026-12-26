/** The reports demo: a plugin of @wms-ts/worker draws reports, and leaflet-wc shows them. */
import type { Report, ReportsContract } from "@mapez/demo-reports-plugin";
import { type LayerHandle, WmsWorkerClient } from "@wms-ts/worker";
import type { LatLng, LeafletMap } from "leaflet";
import {
  defineLeafletElements,
  MapElement,
  PopupElement,
  WMSWorkerLayerElement,
} from "../../src/index.js";

/** Finds an element by id, failing loudly if the page and script disagree. */
function byId<T extends Element>(id: string, type: abstract new (...args: never[]) => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new TypeError(`#${id} should be a ${type.name}`);
  }
  return element;
}

defineLeafletElements();

const map = byId("map", MapElement);
const layer = byId("reports", WMSWorkerLayerElement);
const popup = byId("popup", PopupElement);
/** What the popup shows. Leaflet moves it into its own popup, so its content is replaced, not it. */
const details = byId("report", HTMLDivElement);
const clear = byId("clear", HTMLButtonElement);
const count = byId("count", HTMLOutputElement);
const status = byId("status", HTMLOutputElement);

function fail(error: unknown): void {
  status.value = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function randomColor(): string {
  const number = Math.floor(Math.random() * 0x1000000);
  return `#${number.toString(16).padStart(6, "0")}`;
}

function rowsOf({ lat, lng, color, timestamp }: Report): HTMLElement {
  const swatch = document.createElement("span");
  swatch.className = "swatch";
  swatch.style.background = color;
  const rows: readonly [string, ...(string | Node)[]][] = [
    ["Latitude", lat.toFixed(5)],
    ["Longitude", lng.toFixed(5)],
    ["Color", swatch, color],
    ["Time", new Date(timestamp).toLocaleString()],
  ];
  const list = document.createElement("dl");
  for (const [name, ...value] of rows) {
    const term = document.createElement("dt");
    term.append(name);
    const description = document.createElement("dd");
    description.append(...value);
    list.append(term, description);
  }
  return list;
}

function start(shown: LeafletMap, reports: LayerHandle<ReportsContract>): void {
  let added = 0;
  let asking = new AbortController();
  /** Closes the popup, and stops the question before. */
  function nextQuestion(): AbortSignal {
    asking.abort();
    asking = new AbortController();
    popup.open = undefined;
    return asking.signal;
  }

  async function ask(latLng: LatLng): Promise<void> {
    const signal = nextQuestion();
    const at = layer.mapAt(latLng);
    if (!at) {
      return;
    }
    try {
      const { answers } = await reports.getFeatureInfo({
        ...at,
        infoFormat: "application/json",
        signal,
      });
      const report = answers[0]?.content;
      if (report) {
        details.replaceChildren(rowsOf(report));
        popup.latLng = latLng;
        popup.open = true;
      }
    } catch (error) {
      if (!signal.aborted) {
        fail(error);
      }
    }
  }

  shown.on("contextmenu", ({ latlng }) => {
    const { lat, lng } = shown.wrapLatLng(latlng);
    const report: Report = { lat, lng, color: randomColor(), timestamp: Date.now() };
    reports.send({ type: "reports:add", report });
    added += 1;
    count.value = String(added);
  });
  shown.on("click", ({ latlng }) => void ask(latlng));
  clear.addEventListener("click", () => {
    nextQuestion();
    reports.send({ type: "reports:clear" });
    added = 0;
    count.value = "0";
  });
  clear.disabled = false;
  status.value = "";
}

const client = new WmsWorkerClient();
client.on("error", fail);
layer.client = client;
try {
  const reports = await client.addLayer<ReportsContract>({
    url: import.meta.env.VITE_REPORTS_PLUGIN,
    options: { name: "reports" },
  });
  if (map.leaflet) {
    start(map.leaflet, reports);
  }
} catch (error) {
  fail(error);
}
