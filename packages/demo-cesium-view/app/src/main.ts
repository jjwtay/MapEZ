/** The page of the demo. */
import { MapWorker, type PluginHandle } from "@map-worker/core";
import {
  Cartesian3,
  KmlDataSource,
  Math as CesiumMath,
  OpenStreetMapImageryProvider,
  ImageryLayer,
} from "@cesium/engine";
import { Viewer } from "@cesium/widgets";
import type { KmlContract } from "./kml-contract.js";
import { ViewOverlay } from "./view-overlay.js";
import { view } from "./view-protocol.js";

function find<E extends Element>(selector: string, type: new () => E): E {
  const found = document.querySelector(selector);
  if (!(found instanceof type)) {
    throw new Error(`There is no ${selector}`);
  }
  return found;
}

interface Stop {
  readonly title: string;
  readonly from: readonly [lng: number, lat: number, height: number];
  readonly heading: number;
  readonly pitch: number;
}

const STOPS: readonly Stop[] = [
  { title: "Airspace, San Francisco", from: [-122.95, 37.05, 38_000], heading: 38, pitch: -28 },
  { title: "Inside the airspace", from: [-122.42, 37.45, 1_300], heading: 12, pitch: 4 },
  { title: "Storms, Kansas", from: [-97.9, 37.1, 45_000], heading: 8, pitch: -18 },
  { title: "Google campus", from: [-122.0885, 37.4185, 260], heading: 40, pitch: -28 },
  { title: "The Pentagon", from: [-77.0605, 38.8625, 750], heading: 22, pitch: -38 },
  { title: "Polygons in the air", from: [-112.341, 36.137, 2_500], heading: 18, pitch: -32 },
];
const FILES = ["airspace", "storms", "google-samples"];

const status = find("#status", HTMLElement);
const viewer = new Viewer("map", {
  baseLayer: new ImageryLayer(
    new OpenStreetMapImageryProvider({ url: "https://tile.openstreetmap.org/" }),
  ),
  animation: false,
  baseLayerPicker: false,
  fullscreenButton: false,
  geocoder: false,
  homeButton: false,
  infoBox: false,
  navigationHelpButton: false,
  sceneModePicker: false,
  selectionIndicator: false,
  timeline: false,
});

function go({ from, heading, pitch }: Stop, duration: number): void {
  viewer.camera.flyTo({
    destination: Cartesian3.fromDegrees(...from),
    orientation: {
      heading: CesiumMath.toRadians(heading),
      pitch: CesiumMath.toRadians(pitch),
      roll: 0,
    },
    duration,
  });
}

const worker = new MapWorker();
worker.on("error", (error) => {
  status.textContent = String(error);
});
const client = await worker.addProtocol(view());
const plugins = new Map<string, PluginHandle<KmlContract>>();

const overlay = new ViewOverlay(viewer, client, async (milliseconds) => {
  const all = await Promise.all(
    shown().map((name) => plugins.get(name)?.request({ type: "kml:stats" })),
  );
  const sum = (key: "faces" | "drawn" | "placingMs" | "paintingMs"): number =>
    all.reduce((total, stats) => total + (stats?.[key] ?? 0), 0);
  status.textContent = `${sum("drawn")} of ${sum("faces")} faces in ${Math.round(milliseconds)} ms: ${sum("placingMs").toFixed(1)} to find the pixels, ${sum("paintingMs").toFixed(1)} to paint`;
});

const boxes = FILES.map((name) => find(`#${name}`, HTMLInputElement));
const shown = (): readonly string[] => FILES.filter((_, index) => boxes[index]?.checked === true);

for (const stop of STOPS) {
  const button = document.createElement("button");
  button.textContent = stop.title;
  button.addEventListener("click", () => go(stop, 2));
  find("#stops", HTMLElement).append(button);
}
for (const box of boxes) {
  box.addEventListener("change", () => {
    overlay.layers = shown();
    void compare();
  });
}
const hide = find("#hide", HTMLInputElement);
hide.addEventListener("change", () => {
  overlay.hidesWhileMoving = hide.checked;
});

/** The same files, drawn by Cesium itself on the graphics card. */
const byCesium = new Map<string, Promise<KmlDataSource>>();
const native = find("#native", HTMLInputElement);
async function load(name: string): Promise<KmlDataSource> {
  const source = await KmlDataSource.load(`kml/${name}.kml`, {
    camera: viewer.camera,
    canvas: viewer.canvas,
  });
  for (const entity of source.entities.values) {
    // The plugin draws all polygons, also those that are off in the file, and nothing else.
    entity.show = true;
    entity.billboard = undefined;
    entity.label = undefined;
    entity.polyline = undefined;
    entity.rectangle = undefined;
  }
  await viewer.dataSources.add(source);
  return source;
}
async function compare(): Promise<void> {
  const names = native.checked ? shown() : [];
  for (const name of names) {
    byCesium.set(name, byCesium.get(name) ?? load(name));
  }
  await Promise.all(
    [...byCesium].map(async ([name, source]) => {
      (await source).show = names.includes(name);
    }),
  );
}
native.addEventListener("change", () => void compare());

const [first] = STOPS;
if (first !== undefined) {
  go(first, 0);
}
await Promise.all(
  FILES.map(async (name) => {
    const plugin = await worker.addPlugin<KmlContract>({
      url: import.meta.env.VITE_KML_PLUGIN,
      options: { name, url: new URL(`kml/${name}.kml`, document.baseURI).href },
    });
    plugins.set(name, plugin);
    await client.addLayers(plugin);
  }),
);
overlay.layers = shown();
