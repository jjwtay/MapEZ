/** The WMS demo: browse a server with wms-ts, draw a layer with leaflet-wc, and click on it. */
import { parseFeatureInfo } from "@wms-ts/feature-info";
import { parseCapabilities, parseException } from "@wms-ts/parser";
import {
  getCapabilitiesUrl,
  getFeatureInfoUrl,
  getMapUrl,
  type GetMapOptions,
} from "@wms-ts/request";
import { domParserAdapter } from "@xmlez/adapter-domparser";
import { EPSG3857, type LeafletMap, type Point } from "leaflet";
import { defineLeafletElements, MapElement, WMSTileLayerElement } from "../../src/index.js";
import {
  type FeatureRow,
  featureRows,
  MAP_CRS,
  mapPixel,
  tileUrl,
  type WmsLayer,
  type WmsService,
  wmsService,
} from "./service.js";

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
const tiles = byId("wms", WMSTileLayerElement);
const server = byId("server", HTMLInputElement);
const filter = byId("filter", HTMLInputElement);
const layerList = byId("layers", HTMLSelectElement);
const styleList = byId("styles", HTMLSelectElement);
const time = byId("time", HTMLInputElement);
const timeExtent = byId("time-extent", HTMLElement);
const legend = byId("legend", HTMLImageElement);
const image = byId("image", HTMLAnchorElement);
const status = byId("status", HTMLOutputElement);
const info = byId("info", HTMLElement);

let service: WmsService | undefined;
let layer: WmsLayer | undefined;

/** Gives the signal for a new request, and stops the one before it. */
function latest(): () => AbortSignal {
  let controller = new AbortController();
  return () => {
    controller.abort();
    controller = new AbortController();
    return controller.signal;
  };
}
const nextLoad = latest();
const nextInfo = latest();

async function load(url: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`The server answers with HTTP status ${response.status}`);
  }
  return response.text();
}

/** Shows an error, unless a newer request stopped this one. */
function report(error: unknown, signal: AbortSignal): void {
  if (!signal.aborted) {
    status.value = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  }
}

/** What the server says went wrong, when `xml` is a service exception. */
function exceptionText(xml: string): string | undefined {
  try {
    const { ServiceException = [] } = parseException(xml, domParserAdapter);
    return ServiceException.map(({ code, value }) => [code, value.trim()].join(" ")).join("; ");
  } catch {
    return undefined;
  }
}

// The request --------------------------------------------------------------

/** The options of GetMap for what the map shows now. GetFeatureInfo has them too. */
function mapOptions(
  shown: LeafletMap,
  { map: { format } }: WmsService,
  { name }: WmsLayer,
): GetMapOptions {
  const bounds = shown.getBounds();
  const southWest = EPSG3857.project(bounds.getSouthWest());
  const northEast = EPSG3857.project(bounds.getNorthEast());
  const { x, y } = shown.getSize();
  return {
    layers: [name],
    styles: [styleList.value],
    crs: MAP_CRS,
    bbox: [southWest.x, southWest.y, northEast.x, northEast.y],
    width: x,
    height: y,
    format,
    transparent: true,
    ...(time.value === "" ? {} : { time: time.value }),
  };
}

function showImageLink(): void {
  if (map.leaflet && service && layer) {
    image.href = getMapUrl(service.map.url, mapOptions(map.leaflet, service, layer));
  }
  image.hidden = !layer;
}

// Layers -------------------------------------------------------------------

const option = (text: string, value: string): HTMLOptionElement => new Option(text, value);

function showLayers(): void {
  const wanted = filter.value.toLowerCase();
  const found = (service?.layers ?? []).filter(({ title, name }) =>
    `${title} ${name}`.toLowerCase().includes(wanted),
  );
  layerList.replaceChildren(
    ...found.map(({ title, name, depth, queryable }) =>
      option(`${"\u2003".repeat(Math.max(0, depth - 1))}${title}${queryable ? " (i)" : ""}`, name),
    ),
  );
  layerList.value = layer?.name ?? "";
}

/** Draws the layer with the style and time that are chosen. */
function draw(): void {
  if (!service || !layer) {
    tiles.url = undefined;
    return;
  }
  tiles.layers = layer.name;
  tiles.styles = styleList.value;
  tiles.format = service.map.format;
  tiles.params = time.value === "" ? {} : { TIME: time.value };
  tiles.url = tileUrl(service.map.url);
  const url = layer.styles.find(({ name }) => name === styleList.value)?.legend;
  legend.hidden = url === undefined;
  legend.src = url ?? "";
  showImageLink();
}

function choose(chosen: WmsLayer | undefined): void {
  nextInfo();
  layer = chosen;
  info.replaceChildren();
  styleList.replaceChildren(...(layer?.styles ?? []).map(({ title, name }) => option(title, name)));
  time.value = layer?.time?.initial ?? "";
  time.disabled = !layer?.time;
  timeExtent.textContent = layer?.time?.extent ?? "";
  const { bounds } = layer ?? {};
  if (bounds && map.leaflet && !map.leaflet.getBounds().intersects([...bounds])) {
    map.leaflet.fitBounds([...bounds]);
  }
  draw();
}

async function open(url: string): Promise<void> {
  const signal = nextLoad();
  service = undefined;
  choose(undefined);
  showLayers();
  status.value = "Loading…";
  try {
    const xml = await load(getCapabilitiesUrl(url), signal);
    const reports: string[] = [];
    try {
      service = wmsService(
        parseCapabilities(xml, domParserAdapter, {
          onReport: ({ name, path, message }) => reports.push(`${message} ${name ?? path}`),
        }),
      );
    } catch (error) {
      throw new Error(exceptionText(xml) ?? String(error), { cause: error });
    }
    const left = reports.length === 0 ? "" : ` Left out: ${reports.join("; ")}`;
    status.value = `${service.title}: ${service.layers.length} layers.${
      service.info ? "" : " No feature info in GML."
    }${left}`;
    showLayers();
  } catch (error) {
    report(error, signal);
  }
}

// Feature info -------------------------------------------------------------

function rowElement({ name, properties }: FeatureRow): HTMLElement {
  const section = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = name;
  const list = document.createElement("dl");
  for (const [term, text] of properties) {
    const title = document.createElement("dt");
    title.textContent = term;
    const value = document.createElement("dd");
    value.textContent = text;
    list.append(title, value);
  }
  section.append(heading, list);
  return section;
}

async function ask(shown: LeafletMap, point: Point): Promise<void> {
  const signal = nextInfo();
  info.replaceChildren();
  if (!service?.info || !layer?.queryable) {
    info.textContent = layer ? "This layer has no feature info in GML." : "";
    return;
  }
  info.textContent = "Asking…";
  try {
    const url = getFeatureInfoUrl(service.info.url, {
      ...mapOptions(shown, service, layer),
      ...mapPixel(point, shown.getSize()),
      infoFormat: service.info.format,
      featureCount: 5,
    });
    const rows = featureRows(parseFeatureInfo(await load(url, signal), domParserAdapter));
    if (!signal.aborted) {
      info.textContent = rows.length === 0 ? "Nothing here." : "";
      info.append(...rows.map(rowElement));
    }
  } catch (error) {
    if (!signal.aborted) {
      info.textContent = "";
    }
    report(error, signal);
  }
}

// The page -----------------------------------------------------------------

byId("open", HTMLFormElement).addEventListener("submit", (event) => {
  event.preventDefault();
  void open(server.value);
});
for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-server]")) {
  button.addEventListener("click", () => {
    server.value = button.dataset["server"] ?? "";
    void open(server.value);
  });
}
filter.addEventListener("input", showLayers);
layerList.addEventListener("change", () =>
  choose(service?.layers.find(({ name }) => name === layerList.value)),
);
styleList.addEventListener("change", draw);
time.addEventListener("change", draw);

function listen(shown: LeafletMap): void {
  shown.on("moveend", showImageLink);
  shown.on("click", (event) => void ask(shown, event.containerPoint));
}
if (map.leaflet) {
  listen(map.leaflet);
}
map.addEventListener("leaflet-ready", () => map.leaflet && listen(map.leaflet));

void open(server.value);
