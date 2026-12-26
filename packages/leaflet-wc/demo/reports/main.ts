/** The reports demo: a plugin of @wms-ts/worker draws reports, and leaflet-wc shows them. */
import type { Report, ReportsContract } from "@mapez/demo-reports-plugin";
import { type GetMapOptions, type LayerHandle, WmsWorkerClient } from "@wms-ts/worker";
import type { LatLng, LeafletMap } from "leaflet";
import {
  defineLeafletElements,
  MapElement,
  PopupElement,
  WMSWorkerLayerElement,
} from "../../src/index.js";
import { type Batch, tileTimer } from "./timings.js";

const MANY = 10_000;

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
const many = byId("many", HTMLButtonElement);
const timings = byId("timings", HTMLDListElement);
const count = byId("count", HTMLOutputElement);
const status = byId("status", HTMLOutputElement);

function fail(error: unknown): void {
  status.value = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function randomColor(): string {
  const number = Math.floor(Math.random() * 0x1000000);
  return `#${number.toString(16).padStart(6, "0")}`;
}

type Row = readonly [name: string, ...value: (string | Node)[]];

function termsOf(rows: readonly Row[]): readonly HTMLElement[] {
  return rows.flatMap(([name, ...value]) => {
    const term = document.createElement("dt");
    term.append(name);
    const description = document.createElement("dd");
    description.append(...value);
    return [term, description];
  });
}

const milliseconds = (duration: number): string => `${duration.toFixed(1)} ms`;

function showTimings({ tiles, totalMs, medianMs, slowestMs }: Batch): void {
  timings.replaceChildren(
    ...termsOf([
      ["Tiles", String(tiles)],
      ["All of them", milliseconds(totalMs)],
      ["Median", milliseconds(medianMs)],
      ["Slowest", milliseconds(slowestMs)],
    ]),
  );
}

/** Reports at random places of the map that is shown. */
function randomReports(shown: LeafletMap, length: number): readonly Report[] {
  const { x, y } = shown.getSize();
  const timestamp = Date.now();
  return Array.from({ length }, () => {
    const place = shown.containerPointToLatLng([Math.random() * x, Math.random() * y]);
    const { lat, lng } = shown.wrapLatLng(place);
    return { lat, lng, color: randomColor(), timestamp };
  });
}

function rowsOf({ lat, lng, color, timestamp }: Report): HTMLElement {
  const swatch = document.createElement("span");
  swatch.className = "swatch";
  swatch.style.background = color;
  const list = document.createElement("dl");
  const rows = termsOf([
    ["Latitude", lat.toFixed(5)],
    ["Longitude", lng.toFixed(5)],
    ["Color", swatch, color],
    ["Time", new Date(timestamp).toLocaleString()],
  ]);
  list.append(...rows);
  return list;
}

function start(shown: LeafletMap, reports: LayerHandle<ReportsContract>): void {
  let added = 0;
  function showCount(reportCount: number): void {
    added = reportCount;
    count.value = added.toLocaleString();
  }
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
    showCount(added + 1);
  });
  shown.on("click", ({ latlng }) => void ask(latlng));
  clear.addEventListener("click", () => {
    nextQuestion();
    reports.send({ type: "reports:clear" });
    showCount(0);
  });
  many.addEventListener("click", () => {
    reports.send({ type: "reports:add-many", reports: randomReports(shown, MANY) });
    showCount(added + MANY);
  });
  clear.disabled = false;
  many.disabled = false;
  status.value = "";
}

const client = new WmsWorkerClient();
client.on("error", fail);
const time = tileTimer(showTimings);
layer.client = {
  // The layer never asks for a format, so it always gets an ImageBitmap; overloads cannot say so.
  getMap: ((options: GetMapOptions) => time(client.getMap(options))) as WmsWorkerClient["getMap"],
  on: (type, listener) => client.on(type, listener),
};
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
