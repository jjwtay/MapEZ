/** The polygons demo: a plugin of @map-worker/core draws them, and leaflet-wc shows them. */
import { MapWorker, type PluginHandle } from "@map-worker/core";
import { type GetMapOptions, type MapResult, wms, type WmsClient } from "@map-worker/wms";
import { xyz, type XyzClient } from "@map-worker/xyz";
import type { PolygonStats, PolygonsContract } from "@mapez/demo-polygons-plugin";
import type { LatLng, LeafletMap, LeafletPointerEvent, Polyline } from "leaflet";
import {
  defineLeafletElements,
  MapElement,
  PaneElement,
  PopupElement,
  WMSWorkerLayerElement,
} from "../../src/index.js";
import { DATELINE_AREAS, DATELINE_VIEW } from "./dateline.js";
import { loadOutlines } from "./outlines.js";
import { runSteps, STEPS } from "./pan-test.js";
import { type DemoProjection, PROJECTIONS } from "./projections.js";
import { type Batch, tileTimer } from "./timings.js";
import { WholeScreenLayer } from "./whole-screen-layer.js";
import { tileOf } from "./tile-of.js";

const MEBIBYTE = 1024 * 1024;
type Mode = "tiles" | "whole";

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
const base = byId("base", PaneElement);
const tiles = byId("tiles", WMSWorkerLayerElement);
const popup = byId("popup", PopupElement);
/** What the popup shows. Leaflet moves it into its own popup, so its content is replaced, not it. */
const details = byId("details", HTMLDivElement);
const status = byId("status", HTMLOutputElement);
const projectionSelect = byId("projection", HTMLSelectElement);
const outlinesBox = byId("outlines", HTMLInputElement);
const blocksBox = byId("blocks", HTMLInputElement);
const cacheSelect = byId("cache", HTMLSelectElement);
const testButton = byId("test", HTMLButtonElement);
const modes = [...document.querySelectorAll<HTMLInputElement>('input[name="mode"]')];

function fail(error: unknown): void {
  status.value = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

const milliseconds = (duration: number): string => `${duration.toFixed(0)} ms`;

function showRows(id: string, rows: readonly (readonly [name: string, value: string])[]): void {
  byId(id, HTMLDListElement).replaceChildren(
    ...rows.flatMap(([name, value]) => {
      const term = document.createElement("dt");
      term.append(name);
      const description = document.createElement("dd");
      description.append(value);
      return [term, description];
    }),
  );
}

// The size of the cache is only read when the worker is made, so another one loads the page again.
const query = new URLSearchParams(location.search);
const cacheSize = query.get("cache") ?? "256";
cacheSelect.value = cacheSize;
cacheSelect.addEventListener("change", () => {
  query.set("cache", cacheSelect.value);
  location.search = query.toString();
});

const worker = new MapWorker({ cache: { maxBytes: Number(cacheSize) * MEBIBYTE } });
worker.on("error", fail);
let client: WmsClient;
/** Only with `?requests=xyz`. */
let xyzClient: XyzClient | undefined;

type Handle = PluginHandle<PolygonsContract>;
/** The layers that are shown, from the bottom to the top. */
let shown: readonly (readonly [name: string, handle: Handle])[] = [];
/** The only layer to show, to compare WMS with XYZ, which has one layer in a tile. */
const only = query.get("layers");
const names = (): readonly string[] =>
  shown.map(([name]) => name).filter((name) => !only || name === only);

const projections = Object.fromEntries(
  PROJECTIONS.map(({ code, definition }) => [code, definition]),
);
async function add(name: string, source: PolygonsContract["options"]["source"]): Promise<Handle> {
  const handle = await worker.addPlugin<PolygonsContract>({
    url: import.meta.env.VITE_POLYGONS_PLUGIN,
    options: { name, source, projections },
  });
  await Promise.all([client.addLayers(handle), xyzClient?.addLayers(handle)]);
  return handle;
}
const dataUrl = (file: string): string => new URL(`./data/${file}`, location.href).href;

/** The numbers of all layers together. */
async function askStats(): Promise<Omit<PolygonStats, "kept">> {
  const all = await Promise.all(
    shown.map(([, handle]) => handle.request({ type: "polygons:stats" })),
  );
  const sum = (of: (stats: PolygonStats) => number): number =>
    all.reduce((total, stats) => total + of(stats), 0);
  return {
    areas: sum(({ areas }) => areas),
    polygons: sum(({ polygons }) => polygons),
    points: sum(({ points }) => points),
    images: Math.max(0, ...all.map(({ images }) => images)),
    drawn: sum(({ drawn }) => drawn),
    skipped: sum(({ skipped }) => skipped),
    projected: sum(({ projected }) => projected),
    projectedMs: sum(({ projectedMs }) => projectedMs),
  };
}

let before = { images: 0, drawn: 0, skipped: 0 };
async function showBatch({ tiles: count, totalMs, medianMs, slowestMs }: Batch): Promise<void> {
  const stats = await askStats();
  const drawnImages = stats.images - before.images;
  showRows("timings", [
    ["Until complete", milliseconds(totalMs)],
    [
      "Images",
      `${count}: ${Math.max(0, count - drawnImages)} from the cache, ${drawnImages} drawn`,
    ],
    ["Median, slowest", `${milliseconds(medianMs)}, ${milliseconds(slowestMs)}`],
    ["Polygons drawn", (stats.drawn - before.drawn).toLocaleString()],
    ["Polygons skipped", (stats.skipped - before.skipped).toLocaleString()],
  ]);
  before = stats;
  showRows("worker", [
    ["Areas", stats.areas.toLocaleString()],
    ["Polygons", stats.polygons.toLocaleString()],
    ["Points", stats.points.toLocaleString()],
    ["Projecting them", `${milliseconds(stats.projectedMs)} the last time`],
  ]);
}

const time = tileTimer((batch) => void showBatch(batch).catch(fail));
let pending = 0;
let wake = (): void => {};
/** The number is on the map too, for a script that drives the page. */
function setPending(count: number): void {
  pending = count;
  map.dataset.pending = String(count);
}
/** Asks for a tile as XYZ when the page is to do so. XYZ has a tile for one layer only. */
async function draw(options: GetMapOptions): Promise<MapResult<ImageBitmap | Blob>> {
  const tile = xyzClient && tileOf(options);
  return xyzClient && tile
    ? { image: await xyzClient.getTile(tile), failed: [] }
    : client.getMap(options);
}

// The layers never ask for a format, so they always get an ImageBitmap; overloads cannot say so.
const getMap = ((options: GetMapOptions) => {
  setPending(pending + 1);
  const end = (): void => {
    setPending(pending - 1);
    if (pending === 0) {
      wake();
    }
  };
  const answer = time(draw(options));
  answer.then(end, end);
  return answer;
}) as WmsClient["getMap"];

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Waits until no image is asked for, and the page has shown the last. */
async function settled(): Promise<void> {
  await nextFrame();
  if (pending > 0) {
    await new Promise<void>((resolve) => {
      wake = resolve;
    });
    return settled();
  }
}

function leaflet(): LeafletMap {
  if (!map.leaflet) {
    throw new Error("There is no map yet");
  }
  return map.leaflet;
}

let mode: Mode = "tiles";
let outlines: Polyline | undefined;
let whole: WholeScreenLayer | undefined;

/** Puts the layers on the map that are there now, since another CRS makes another map. */
function addOwnLayers(): void {
  whole?.remove();
  whole = undefined;
  if (mode === "whole") {
    whole = new WholeScreenLayer(getMap, names(), "polygons", fail);
    whole.addTo(leaflet());
  }
  outlines?.remove();
  if (outlinesBox.checked) {
    outlines?.addTo(leaflet());
  }
}

function setMode(next: Mode): void {
  mode = next;
  for (const input of modes) {
    input.checked = input.value === next;
  }
  tiles.client =
    next === "tiles" ? { getMap, on: (type, listener) => client.on(type, listener) } : undefined;
  addOwnLayers();
}

function showLayers(layers: typeof shown): void {
  shown = layers;
  tiles.layers = names().join(",");
  whole?.setLayers(names());
}

function backgroundOf({ background, code }: DemoProjection): HTMLElement | undefined {
  if (background === "streets") {
    const layer = document.createElement("leaflet-tile-layer");
    layer.setAttribute("url", "https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    layer.setAttribute("max-zoom", "19");
    layer.setAttribute("attribution", "&copy; OpenStreetMap contributors");
    return layer;
  }
  if (background === "satellite") {
    const layer = document.createElement("leaflet-wms-tile-layer");
    const id = code.replace(":", "").toLowerCase();
    layer.setAttribute("url", `https://gibs.earthdata.nasa.gov/wms/${id}/best/wms.cgi`);
    layer.setAttribute("layers", "BlueMarble_NextGeneration,Coastlines");
    layer.setAttribute("version", "1.3.0");
    layer.setAttribute("attribution", "NASA EOSDIS GIBS");
    return layer;
  }
  return undefined;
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
  // Without tiles, the map around the point is that of a layer that is not on the map.
  const at = tiles.mapAt(latLng);
  if (!at) {
    status.value = "Clicks work with tiles.";
    return;
  }
  try {
    const { answers } = await client.getFeatureInfo({
      ...at,
      infoFormat: "application/json",
      signal,
    });
    const content = answers[0]?.content as { readonly name: string } | undefined;
    if (content) {
      details.textContent = content.name;
      popup.latLng = latLng;
      popup.open = true;
    }
  } catch (error) {
    if (!signal.aborted) {
      fail(error);
    }
  }
}

const onClick = ({ latlng }: LeafletPointerEvent): void => void ask(latlng);

function goTo(center: MapElement["center"], zoom: number): void {
  if (center !== undefined) {
    leaflet().setView(center, zoom, { animate: false });
  }
}

const isWorld = ({ background }: DemoProjection): boolean => background !== "satellite";

let projection: DemoProjection | undefined;
async function setProjection(next: DemoProjection): Promise<void> {
  // The map moves by itself when the new projection does not have its center.
  const zoom = projection && isWorld(projection) && isWorld(next) ? leaflet().getZoom() : next.zoom;
  projection = next;
  nextQuestion();
  outlines?.remove();
  whole?.remove();
  base.replaceChildren();
  map.crs = next.crs;
  await nextFrame();
  leaflet().setZoom(zoom, { animate: false });
  const background = backgroundOf(next);
  if (background) {
    base.append(background);
  }
  leaflet().on("click", onClick);
  addOwnLayers();
}

/** Says that everything has to be drawn again, which empties the cache. */
function emptyCache(): void {
  for (const [, handle] of shown) {
    handle.send({ type: "polygons:redraw" });
  }
}

async function runTest(): Promise<void> {
  testButton.disabled = true;
  const start = { center: leaflet().getCenter(), zoom: leaflet().getZoom() };
  const chosen = mode;
  const run = async (tested: Mode): Promise<readonly number[]> => {
    status.value = tested === "tiles" ? "Testing tiles…" : "Testing the whole screen…";
    setMode(tested);
    goTo(start.center, start.zoom);
    // The whole screen does not use the cache.
    if (tested === "tiles") {
      emptyCache();
    }
    await askStats();
    await settled();
    return runSteps(leaflet(), settled);
  };
  const inTiles = await run("tiles");
  const inWhole = await run("whole");
  const rows = [
    ["", "Tiles", "Whole screen"],
    ...STEPS.map(({ name }, i) => [
      name,
      milliseconds(inTiles[i] ?? 0),
      milliseconds(inWhole[i] ?? 0),
    ]),
  ];
  byId("results", HTMLTableElement).replaceChildren(
    ...rows.map((cells) => {
      const row = document.createElement("tr");
      row.append(
        ...cells.map((text, i) => {
          const cell = document.createElement(i === 0 ? "th" : "td");
          cell.append(text);
          return cell;
        }),
      );
      return row;
    }),
  );
  setMode(chosen);
  status.value = "";
  testButton.disabled = false;
}

async function toggleBlocks(): Promise<void> {
  blocksBox.disabled = true;
  const blocks = shown.find(([name]) => name === "blocks");
  if (blocks) {
    showLayers(shown.filter((layer) => layer !== blocks));
    await blocks[1].remove();
  } else {
    status.value = "Loading the block groups…";
    const added = ["blocks", await add("blocks", dataUrl("block-groups.bin"))] as const;
    // Under the test polygons, which are the last.
    showLayers([...shown.slice(0, -1), added, ...shown.slice(-1)]);
    status.value = "";
  }
  before = await askStats();
  blocksBox.disabled = false;
}

projectionSelect.append(...PROJECTIONS.map(({ title }) => new Option(title)));
projectionSelect.addEventListener("change", () => {
  const next = PROJECTIONS[projectionSelect.selectedIndex];
  if (next) {
    setProjection(next).catch(fail);
  }
});
outlinesBox.addEventListener("change", addOwnLayers);
blocksBox.addEventListener("change", () => void toggleBlocks().catch(fail));
for (const input of modes) {
  input.addEventListener("change", () => setMode(input.value === "whole" ? "whole" : "tiles"));
}
byId("redraw", HTMLButtonElement).addEventListener("click", emptyCache);
testButton.addEventListener("click", () => {
  runTest().catch((error: unknown) => {
    fail(error);
    testButton.disabled = false;
  });
});
byId("dateline", HTMLButtonElement).addEventListener("click", () => {
  const { center, zoom } = projection?.dateline ?? DATELINE_VIEW;
  goTo(center, zoom);
});
byId("usa", HTMLButtonElement).addEventListener("click", () => goTo([39, -96], 5));

try {
  client = await worker.addProtocol(wms());
  if (query.get("requests") === "xyz") {
    xyzClient = await worker.addProtocol(xyz());
  }
  tiles.worker = worker;
  const [first] = PROJECTIONS;
  if (first) {
    await setProjection(first);
  }
  const loaded = await Promise.all([
    add("districts", dataUrl("districts.bin")),
    add("dateline", DATELINE_AREAS),
  ]);
  outlines = await loadOutlines(dataUrl("countries.json"), "outlines");
  showLayers([
    ["districts", loaded[0]],
    ["dateline", loaded[1]],
  ]);
  setMode("tiles");
  testButton.disabled = false;
  status.value = "";
} catch (error) {
  fail(error);
}
