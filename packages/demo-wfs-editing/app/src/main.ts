/**
 * A map whose provinces and cities are in a web worker. `<leaflet-wms-worker-layer>` shows them with
 * WMS, and draws what is outdated again by itself. This page only finds and edits them, with WFS.
 */
import type { FeatureCollection, TransactionOptions, WfsFeature } from "@map-worker/wfs";
import type { WmsClient } from "@map-worker/wms";
import {
  defineLeafletElements,
  MapElement,
  PaneElement,
  PolylineElement,
  WMSWorkerLayerElement,
} from "@mapez/leaflet-wc";
import type { LatLng, LeafletMap } from "leaflet";
import { hasCorner, moveCorner, type Position, toLatLngs } from "./geometry.js";
import { type MapServer, startMapServer } from "./map-server.js";
import { RequestLog } from "./request-log.js";
import { boxOf, SelectionView } from "./selection-view.js";

/** Finds an element by id, failing loudly if the page and script disagree. */
function byId<T extends Element>(id: string, type: abstract new (...args: never[]) => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new TypeError(`#${id} should be a ${type.name}`);
  }
  return element;
}

defineLeafletElements();

const mapElement = byId("map", MapElement);
const tiles = byId("tiles", WMSWorkerLayerElement);
const districts = byId("districts", WMSWorkerLayerElement);
const showDistricts = byId("show-districts", HTMLInputElement);
const districtsHint = byId("districts-hint", HTMLElement);
const editing = byId("editing", PaneElement);
const status = byId("status", HTMLOutputElement);
const hint = byId("hint", HTMLElement);
const form = byId("form", HTMLFormElement);
const search = byId("search", HTMLInputElement);
const addCity = byId("add-city", HTMLButtonElement);
const addArea = byId("add-area", HTMLButtonElement);
const finish = byId("finish", HTMLButtonElement);
const shared = byId("shared", HTMLInputElement);
const input = {
  name: byId("name", HTMLInputElement),
  country: byId("country", HTMLInputElement),
  people: byId("people", HTMLInputElement),
  kind: byId("kind", HTMLInputElement),
};
const log = new RequestLog(byId("log", HTMLOListElement));

type TypeName = "provinces" | "cities";
interface Selected {
  readonly typeName: TypeName;
  readonly feature: WfsFeature;
}

function fail(error: unknown): void {
  status.value = error instanceof Error ? error.message : String(error);
}

/** Does something that a person asked for, and says why when it is not possible. */
function run(action: () => Promise<unknown>): void {
  status.value = "";
  action().catch(fail);
}

function leaflet(): LeafletMap {
  if (!mapElement.leaflet) {
    throw new Error("There is no map yet");
  }
  return mapElement.leaflet;
}

let server: MapServer;
let selected: Selected | undefined;
/** The corners so far of an area that is drawn. */
let draft: readonly Position[] | undefined;
let isAddingCity = false;

const view = new SelectionView(editing, (from, to) => run(() => moveSelected(from, to)));

function showHint(hasHandles = true): void {
  if (isAddingCity) {
    hint.textContent = "Click where the city is.";
  } else if (draft) {
    hint.textContent = "Click at each corner of the area, 3 or more, and then finish it.";
  } else if (!selected) {
    hint.textContent = "Click on a province or a city.";
  } else if (hasHandles) {
    hint.textContent = "Drag a white handle to move it. The map is drawn again when you let go.";
  } else {
    hint.textContent = "Zoom in on its border to get handles that you can drag.";
  }
}

/** Draws the selection, or the area that is being made, over the tiles. */
function showEditing(): void {
  if (draft) {
    const line = new PolylineElement();
    line.color = "#e63946";
    line.dashArray = "6, 6";
    line.interactive = false;
    line.latLngs = toLatLngs([[draft]]).flat(2);
    editing.replaceChildren(line);
    showHint();
    return;
  }
  showHint(view.show(selected?.feature.geometry, leaflet()));
}

function setSelected(next: Selected | undefined): void {
  selected = next;
  const isCity = next?.typeName === "cities";
  form.hidden = !next;
  byId("people-field", HTMLElement).hidden = !isCity;
  byId("kind-field", HTMLElement).hidden = isCity;
  byId("shared-field", HTMLElement).hidden = isCity;
  for (const [name, element] of Object.entries(input)) {
    element.value = String(next?.feature.properties[name] ?? "");
  }
  showEditing();
}

/** What is chosen to be added by the next clicks. */
function setAdding(what: "city" | "area" | undefined): void {
  isAddingCity = what === "city";
  draft = what === "area" ? [] : undefined;
  addCity.ariaPressed = String(isAddingCity);
  addArea.ariaPressed = String(what === "area");
  finish.hidden = what !== "area";
  setSelected(undefined);
}

async function find(typeName: TypeName, id: string | undefined): Promise<Selected | undefined> {
  if (id === undefined) {
    return undefined;
  }
  const { features } = await log.time(
    "WFS",
    `getFeature: ${typeName} ${id}`,
    server.client.getFeature({ typeName, ids: [id] }),
  );
  return features[0] && { typeName, feature: features[0] };
}

/** Makes changes, all or none. Then the worker tells the layer on the map which tiles to redraw. */
async function edit(text: string, changes: TransactionOptions): Promise<readonly string[]> {
  const answer = server.client.transaction(changes);
  return (await log.time("WFS", `transaction: ${text}`, answer)).insertedIds;
}

async function moveSelected(from: Position, to: Position): Promise<void> {
  if (!selected) {
    return;
  }
  const { typeName, feature } = selected;
  const [x = 0, y = 0] = from;
  let moving: readonly WfsFeature[] = [feature];
  if (typeName === "provinces" && shared.checked) {
    const { features } = await log.time(
      "WFS",
      "getFeature: provinces at the corner",
      server.client.getFeature({ typeName, bbox: [x, y, x, y] }),
    );
    moving = features.filter(({ geometry }) => geometry && hasCorner(geometry, from));
  }
  try {
    await edit(`${moving.length} updated`, {
      update: moving.map(({ id, geometry }) => ({
        typeName,
        id,
        geometry: geometry && moveCorner(geometry, from, to),
      })),
    });
  } finally {
    // Also when it failed, so that the handle goes back.
    setSelected(await find(typeName, feature.id));
  }
}

async function select(latLng: LatLng): Promise<void> {
  const at = tiles.mapAt(latLng);
  if (!at) {
    return;
  }
  const { answers } = await log.time(
    "WMS",
    "getFeatureInfo",
    server.maps.getFeatureInfo({ ...at, infoFormat: "application/geo+json" }),
  );
  const [top] = answers;
  // The plugin of the features gives GeoJSON for this format.
  const content = top?.content as FeatureCollection | undefined;
  const typeName = top?.layer === "cities" ? "cities" : "provinces";
  setSelected(await find(typeName, content?.features[0]?.id));
}

/** A client for a layer on the map, whose requests are in the list. */
function clientFor(layers: string): NonNullable<WMSWorkerLayerElement["client"]> {
  const { maps } = server;
  const count = log.tiles(layers);
  // The layer only asks for bitmaps, which the overloads of `getMap` cannot say here.
  const getMap = ((options: Parameters<WmsClient["getMap"]>[0]) => {
    const answer = maps.getMap(options);
    count(answer);
    return answer;
  }) as WmsClient["getMap"];
  return { getMap, on: (type, listener) => maps.on(type, listener) };
}

let districtsLoaded: Promise<string> | undefined;
/** Loads the districts the first time. @returns What there is of them. */
async function loadDistricts(): Promise<string> {
  const start = performance.now();
  const stats = await (await server.addDistricts())();
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  const [polygons, points] = [stats.polygons.toLocaleString(), stats.points.toLocaleString()];
  return `${polygons} polygons with ${points} points, loaded in ${seconds} s. Click on one to see its name.`;
}

async function toggleDistricts(): Promise<void> {
  if (!showDistricts.checked) {
    districts.client = undefined;
    return;
  }
  districtsHint.textContent = "Loading 107 MB…";
  try {
    districtsLoaded ??= loadDistricts();
    districtsHint.textContent = await districtsLoaded;
    // It can have been switched off while it was loading.
    districts.client = showDistricts.checked ? clientFor("districts") : undefined;
  } catch (error) {
    districtsLoaded = undefined;
    showDistricts.checked = false;
    districtsHint.textContent = "The districts could not be loaded.";
    throw error;
  }
}

/** Says the name of the district at a click, when they are shown. */
async function nameDistrict(latLng: LatLng): Promise<void> {
  const at = districts.mapAt(latLng);
  if (at) {
    const { answers } = await log.time(
      "WMS",
      "getFeatureInfo: districts",
      server.maps.getFeatureInfo({ ...at, infoFormat: "application/json" }),
    );
    // The plugin of the districts gives this for JSON.
    const content = answers[0]?.content as { readonly name: string } | undefined;
    districtsHint.textContent = content
      ? `District: ${content.name}`
      : "There is no district here.";
  }
}

async function insertCity({ lng, lat }: LatLng): Promise<void> {
  const [id] = await edit("1 inserted", {
    insert: [
      {
        typeName: "cities",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: { name: "New city", country: null, people: 0 },
      },
    ],
  });
  setAdding(undefined);
  setSelected(await find("cities", id));
  input.name.select();
}

async function insertArea(): Promise<void> {
  const [first] = draft ?? [];
  if (!draft || !first || draft.length < 3) {
    throw new Error("An area needs 3 corners or more.");
  }
  const [id] = await edit("1 inserted", {
    insert: [
      {
        typeName: "provinces",
        geometry: { type: "Polygon", coordinates: [[...draft, first]] },
        properties: { name: "New area", country: null, kind: "Area" },
      },
    ],
  });
  setAdding(undefined);
  setSelected(await find("provinces", id));
  input.name.select();
}

function onClick(latLng: LatLng): void {
  if (isAddingCity) {
    run(() => insertCity(latLng));
  } else if (draft) {
    draft = [...draft, [latLng.lng, latLng.lat]];
    showEditing();
  } else {
    run(() => Promise.all([select(latLng), nameDistrict(latLng)]));
  }
}

function cityRow({ id, properties }: WfsFeature): HTMLElement {
  const row = document.createElement("tr");
  const name = document.createElement("td");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = String(properties["name"] ?? "");
  button.addEventListener("click", () =>
    run(async () => {
      setAdding(undefined);
      const found = await find("cities", id);
      if (found?.feature.geometry?.type === "Point") {
        const [x = 0, y = 0] = found.feature.geometry.coordinates;
        leaflet().setView([y, x], Math.max(8, leaflet().getZoom()), { animate: false });
      }
      setSelected(found);
    }),
  );
  name.append(button);
  const people = document.createElement("td");
  people.textContent = Number(properties["people"] ?? 0).toLocaleString();
  row.append(name, people);
  return row;
}

let asking = new AbortController();
/** The largest cities on the map, or those of the whole world whose name is searched for. */
async function showCities(): Promise<void> {
  asking.abort();
  asking = new AbortController();
  const { signal } = asking;
  const text = search.value.trim();
  const which = {
    typeName: "cities",
    signal,
    ...(text === ""
      ? { bbox: boxOf(leaflet()) }
      : { filter: { op: "like", field: "name", pattern: `${text}%` } as const }),
  };
  try {
    const [{ features }, count] = await log.time(
      "WFS",
      text === "" ? "getFeature: cities in this area" : `getFeature: cities like ${text}%`,
      Promise.all([
        server.client.getFeature({
          ...which,
          sortBy: [{ field: "people", descending: true }],
          count: 8,
          geometry: false,
        }),
        server.client.countFeatures(which),
      ]),
    );
    byId("cities", HTMLElement).replaceChildren(...features.map(cityRow));
    const where = text === "" ? "in this area" : "in the world";
    byId("count", HTMLElement).textContent = `${count.toLocaleString()} ${where}, largest first`;
  } catch (error) {
    if (!signal.aborted) {
      fail(error);
    }
  }
}

function listen(): void {
  leaflet().on("click", ({ latlng }) => onClick(latlng));
  leaflet().on("moveend", () => {
    showEditing();
    void showCities();
  });
  server.client.on("outdated", () => void showCities());
  showDistricts.addEventListener("change", () => run(toggleDistricts));
  search.addEventListener("input", () => void showCities());
  addCity.addEventListener("click", () => setAdding(isAddingCity ? undefined : "city"));
  addArea.addEventListener("click", () => setAdding(draft ? undefined : "area"));
  finish.addEventListener("click", () => run(insertArea));
  byId("close", HTMLButtonElement).addEventListener("click", () => setSelected(undefined));
  byId("delete", HTMLButtonElement).addEventListener("click", () =>
    run(async () => {
      if (selected) {
        const { typeName, feature } = selected;
        await edit("1 deleted", { delete: [{ typeName, id: feature.id }] });
        setSelected(undefined);
      }
    }),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(async () => {
      if (selected) {
        const { typeName, feature } = selected;
        const { value: people } = input.people;
        const properties = {
          name: input.name.value,
          country: input.country.value,
          ...(typeName === "cities"
            ? { people: people === "" ? null : Number(people) }
            : { kind: input.kind.value }),
        };
        await edit("1 updated", { update: [{ typeName, id: feature.id, properties }] });
        setSelected(await find(typeName, feature.id));
      }
    });
  });
  byId("reset", HTMLButtonElement).addEventListener("click", () =>
    run(async () => {
      await server.reset();
      location.reload();
    }),
  );
}

try {
  const start = performance.now();
  server = await startMapServer(fail);
  // A browser can bring back what was chosen before a reload.
  showDistricts.checked = false;
  tiles.client = clientFor("provinces and cities");
  listen();
  showHint();
  await showCities();
  status.value = `Ready in ${((performance.now() - start) / 1000).toFixed(1)} s`;
  document.body.dataset["ready"] = "";
} catch (error) {
  fail(error);
}
