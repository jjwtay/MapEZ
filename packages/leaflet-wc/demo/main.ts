import { CircleMarker, type LatLngTuple } from "leaflet";
import {
  CircleElement,
  CircleMarkerElement,
  CustomControlElement,
  DefaultIconElement,
  defineLeafletElements,
  DivIconElement,
  FeatureGroupElement,
  GeoJSONElement,
  IconElement,
  ImageOverlayElement,
  LayersControlElement,
  type LeafletElement,
  MapElement,
  MarkerElement,
  PaneElement,
  PolygonElement,
  PolylineElement,
  PopupElement,
  RendererElement,
  ScaleControlElement,
  SVGOverlayElement,
  TileLayerElement,
  TooltipElement,
  VideoOverlayElement,
  WMSTileLayerElement,
} from "../src/index.js";

/** Finds an element by id, failing loudly if the page and script disagree. */
function byId<T extends Element>(id: string, type: abstract new (...args: never[]) => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new TypeError(`#${id} should be a ${type.name}`);
  }
  return element;
}

// Event log --------------------------------------------------------------

const log = byId("log", HTMLOListElement);

function addLogEntry(text: string): void {
  const item = document.createElement("li");
  item.textContent = `${new Date().toLocaleTimeString()} ${text}`;
  log.prepend(item);
  while (log.children.length > 60) {
    log.lastElementChild?.remove();
  }
}

const describe = (element: Element): string =>
  `<${element.localName}${element.id ? `#${element.id}` : ""}>`;

// Listen before the elements are defined, so the log also shows the first
// Leaflet objects they create. `leaflet-ready` does not bubble, so each
// element gets its own listener.
for (const element of document.querySelectorAll("leaflet-map, leaflet-map *")) {
  element.addEventListener("leaflet-ready", (event) => {
    const created = event instanceof CustomEvent ? event.detail : undefined;
    const name = typeof created === "object" && created !== null ? created.constructor.name : "?";
    addLogEntry(`${describe(element)} created a Leaflet ${name}`);
  });
}

defineLeafletElements();

// Elements ---------------------------------------------------------------

const map = byId("map", MapElement);
const tiles = byId("tiles", TileLayerElement);
const wms = byId("wms", WMSTileLayerElement);
const image = byId("image", ImageOverlayElement);
const video = byId("video", VideoOverlayElement);
const svg = byId("svg", SVGOverlayElement);
const polygon = byId("polygon", PolygonElement);
const polyline = byId("polyline", PolylineElement);
const circle = byId("circle", CircleElement);
const circleMarker = byId("circle-marker", CircleMarkerElement);
const marker = byId("marker", MarkerElement);
const markerPopup = byId("marker-popup", PopupElement);
const europePopup = byId("europe-popup", PopupElement);
const circleTooltip = byId("circle-tooltip", TooltipElement);
const geojson = byId("geojson", GeoJSONElement);
const geojsonPopup = byId("geojson-popup", PopupElement);
const group = byId("group", FeatureGroupElement);
const layers = byId("layers", LayersControlElement);
const legend = byId("legend", CustomControlElement);
const scale = byId("scale", ScaleControlElement);

/** Sets an option on an element and logs it, so the log shows what followed. */
function set<E extends LeafletElement<object>, K extends keyof E & string>(
  element: E,
  property: K,
  value: E[K],
): void {
  element[property] = value;
  addLogEntry(`${describe(element)}.${property} = ${JSON.stringify(value)}`);
}

/** Runs `setUp` on an element's Leaflet object now and whenever it is replaced. */
function onLeaflet<T extends object>(
  element: LeafletElement<T>,
  setUp: (leaflet: T) => void,
): void {
  if (element.leaflet) {
    setUp(element.leaflet);
  }
  element.addEventListener("leaflet-ready", () => {
    if (element.leaflet) {
      setUp(element.leaflet);
    }
  });
}

// Clicks -----------------------------------------------------------------

for (const element of [marker, polygon, polyline, circle, circleMarker]) {
  element.addEventListener("click", ({ latlng }) => {
    addLogEntry(`${describe(element)} click at ${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}`);
  });
}

// Places -----------------------------------------------------------------

const PLACES: Readonly<Record<string, { readonly center: LatLngTuple; readonly zoom: number }>> = {
  london: { center: [51.505, -0.09], zoom: 13 },
  europe: { center: [46, 16], zoom: 5 },
  patricia: { center: [22.5, -115], zoom: 5 },
};

for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-place]")) {
  button.addEventListener("click", () => {
    const place = PLACES[button.dataset["place"] ?? ""];
    if (place) {
      set(map, "center", place.center);
      set(map, "zoom", place.zoom);
    }
  });
}

const view = byId("view", HTMLOutputElement);
const showView = (): void => {
  const center = map.leaflet?.getCenter();
  view.value = center
    ? `${center.lat.toFixed(4)}, ${center.lng.toFixed(4)} @ zoom ${map.zoom}`
    : "";
};
map.addEventListener("moveend", showView);
onLeaflet(map, showView);
map.addEventListener("popupopen", ({ popup }) => {
  const place = popup.getLatLng();
  if (place) {
    addLogEntry(`a popup opens at ${place.lat.toFixed(4)}, ${place.lng.toFixed(4)}`);
  }
});

// Map options ------------------------------------------------------------

const checkbox = (id: string, onChange: (checked: boolean) => void): void => {
  const input = byId(id, HTMLInputElement);
  input.addEventListener("change", () => onChange(input.checked));
};

const range = (id: string, onInput: (value: number) => void): void => {
  const input = byId(id, HTMLInputElement);
  input.addEventListener("input", () => onInput(input.valueAsNumber));
};

checkbox("dragging", (checked) => set(map, "dragging", checked));
checkbox("scroll-wheel-zoom", (checked) => set(map, "scrollWheelZoom", checked));
checkbox("zoom-control", (checked) => set(map, "zoomControl", checked));
checkbox("world-copy-jump", (checked) => set(map, "worldCopyJump", checked));

// Pane order -------------------------------------------------------------

const paneList = byId("panes", HTMLOListElement);
const panes = (): PaneElement[] =>
  [...map.children].filter((child) => child instanceof PaneElement);

function movePane(pane: PaneElement, step: -1 | 1): void {
  const siblings = panes();
  const target = siblings[siblings.indexOf(pane) + step];
  if (target) {
    map.insertBefore(pane, step < 0 ? target : target.nextElementSibling);
    addLogEntry(`moved <leaflet-pane name="${pane.paneName}"> ${step < 0 ? "down" : "up"}`);
  }
}

function paneItem(pane: PaneElement): HTMLLIElement {
  const item = document.createElement("li");
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = `${pane.paneName} (z-index ${pane.leaflet?.style.zIndex ?? "–"})`;
  const up = document.createElement("button");
  up.type = "button";
  up.textContent = "↑";
  up.title = "Draw above the next pane";
  up.addEventListener("click", () => movePane(pane, 1));
  const down = document.createElement("button");
  down.type = "button";
  down.textContent = "↓";
  down.title = "Draw below the previous pane";
  down.addEventListener("click", () => movePane(pane, -1));
  item.append(name, up, down);
  return item;
}

function renderPanes(): void {
  paneList.replaceChildren();
  // Prepend, so the top of the stack is listed first, as it appears on screen.
  for (const pane of panes()) {
    paneList.prepend(paneItem(pane));
  }
}

// The map restacks its panes in its own observer; render after it has run.
new MutationObserver(() => queueMicrotask(renderPanes)).observe(map, { childList: true });
renderPanes();

// Tiles ------------------------------------------------------------------

const TILE_SOURCES: Readonly<
  Record<string, { url: string; attribution: string; maxZoom: number }>
> = {
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  },
  topo: {
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors, SRTM | &copy; OpenTopoMap (CC-BY-SA)",
    maxZoom: 17,
  },
};

const tileSelect = byId("tiles-url", HTMLSelectElement);
tileSelect.addEventListener("change", () => {
  const source = TILE_SOURCES[tileSelect.value];
  if (source) {
    set(tiles, "url", source.url);
    set(tiles, "attribution", source.attribution);
    set(tiles, "maxZoom", source.maxZoom);
  }
});
range("tiles-opacity", (value) => set(tiles, "opacity", value));

// WMS --------------------------------------------------------------------

const wmsPane = wms.parentElement;
const wmsPaneNext = wmsPane?.nextElementSibling ?? null;
checkbox("wms-visible", (checked) => {
  if (!wmsPane) {
    return;
  }
  if (checked) {
    map.insertBefore(wmsPane, wmsPaneNext?.parentElement === map ? wmsPaneNext : null);
  } else {
    wmsPane.remove();
  }
  addLogEntry(`${checked ? "added" : "removed"} <leaflet-pane name="wms">`);
});
const wmsLayers = byId("wms-layers", HTMLSelectElement);
wmsLayers.addEventListener("change", () => set(wms, "layers", wmsLayers.value));
range("wms-opacity", (value) => set(wms, "opacity", value));

// Overlays ---------------------------------------------------------------

range("image-opacity", (value) => set(image, "opacity", value));
checkbox("video-controls", (checked) => set(video, "controls", checked));
checkbox("video-loop", (checked) => set(video, "loop", checked));
range("svg-opacity", (value) => set(svg, "opacity", value));

// Shapes -----------------------------------------------------------------

const circleTooltipRadius = byId("circle-tooltip-radius", HTMLSpanElement);
range("circle-radius", (value) => {
  set(circle, "radius", value);
  circleTooltipRadius.textContent = String(value);
});
const polygonFill = byId("polygon-fill", HTMLInputElement);
polygonFill.addEventListener("input", () => set(polygon, "fillColor", polygonFill.value));
range("polyline-weight", (value) => set(polyline, "weight", value));
checkbox("polyline-dashed", (checked) => set(polyline, "dashArray", checked ? "8, 8" : undefined));
range("circle-marker-radius", (value) => set(circleMarker, "radius", value));
checkbox("marker-draggable", (checked) => set(marker, "leafletDraggable", checked));

const markerPosition = byId("marker-position", HTMLOutputElement);
const markerPopupPosition = byId("marker-popup-position", HTMLSpanElement);
const showMarker = (): void => {
  const position = marker.leaflet?.getLatLng();
  const text = position ? `${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}` : "";
  markerPosition.value = text;
  // The popup's content is this element's own children, so editing them updates the popup.
  markerPopupPosition.textContent = text;
};
marker.addEventListener("move", showMarker);
onLeaflet(marker, showMarker);

// Canvas and SVG ----------------------------------------------------------

const dotsCount = byId("dots-count", HTMLInputElement);
const dotsNumber = byId("dots-number", HTMLOutputElement);
const dotsRenderer = byId("dots-renderer", HTMLSelectElement);

function createDot(): CircleMarkerElement {
  const dot = document.createElement("leaflet-circle-marker");
  const color = `hsl(${Math.round(Math.random() * 360)} 70% 45%)`;
  dot.latLng = [51.44 + Math.random() * 0.13, -0.25 + Math.random() * 0.32];
  Object.assign(dot, { radius: 4, weight: 1, fillOpacity: 0.7, color });
  dot.addEventListener("click", () => addLogEntry(`a dot with color ${color}`));
  return dot;
}

/** Puts as many dots as wanted in the chosen renderer. */
function showDots(): void {
  const renderer = byId(dotsRenderer.value, RendererElement);
  const count = Number(dotsCount.value);
  const dots = [...document.querySelectorAll("#canvas-dots > *, #svg-dots > *")].slice(0, count);
  const start = performance.now();
  for (const other of document.querySelectorAll("#canvas-dots, #svg-dots")) {
    other.replaceChildren();
  }
  while (dots.length < count) {
    dots.push(createDot());
  }
  renderer.append(...dots);
  const time = Math.round(performance.now() - start);
  addLogEntry(`${describe(renderer)} has ${count} dots, after ${time} ms`);
}
dotsCount.addEventListener("input", () => {
  dotsNumber.value = dotsCount.value;
});
dotsCount.addEventListener("change", showDots);
dotsRenderer.addEventListener("change", showDots);

// Icons for markers -------------------------------------------------------

const pinIcon = byId("pin-icon", DefaultIconElement);
const pinColor = byId("pin-color", HTMLInputElement);
pinColor.addEventListener("input", () => set(pinIcon, "color", pinColor.value));
const badge = byId("badge", MarkerElement);
const badgeIcon = byId("badge-icon", DivIconElement);
range("badge-size", (value) => set(badgeIcon, "iconSize", value));
checkbox("badge-shown", (checked) => {
  if (checked) {
    badge.append(badgeIcon);
  } else {
    badgeIcon.remove();
  }
});
const badgeCount = document.createElement("b");
let clicks = 0;
badge.addEventListener("click", () => {
  clicks += 1;
  badgeCount.textContent = String(clicks);
});
badgeCount.textContent = "0";
badgeIcon.replaceChildren(badgeCount);
byId("logo-icon", IconElement).iconUrl = new URL(
  "../../../docs/public/logo.svg",
  import.meta.url,
).href;

// Popups and tooltips -----------------------------------------------------

/** Keeps a checkbox in step with an overlay's `open` attribute, which Leaflet also changes. */
function bindOpen(id: string, overlay: PopupElement | TooltipElement): void {
  const input = byId(id, HTMLInputElement);
  input.addEventListener("change", () => set(overlay, "open", input.checked));
  const show = (): void => {
    input.checked = overlay.hasAttribute("open");
  };
  new MutationObserver(() => {
    show();
    addLogEntry(`${describe(overlay)} ${overlay.hasAttribute("open") ? "opened" : "closed"}`);
  }).observe(overlay, { attributes: true, attributeFilter: ["open"] });
  show();
}

bindOpen("marker-popup-open", markerPopup);
bindOpen("europe-popup-open", europePopup);
checkbox("tooltip-permanent", (checked) => {
  set(circleTooltip, "permanent", checked);
  // A replaced tooltip keeps its open state, so close it to show it only on hover.
  set(circleTooltip, "open", checked);
});
const tooltipDirection = byId("tooltip-direction", HTMLSelectElement);
tooltipDirection.addEventListener("change", () => {
  // The element checks the value, as it does for any attribute.
  circleTooltip.setAttribute("direction", tooltipDirection.value);
  addLogEntry(`${describe(circleTooltip)} direction="${tooltipDirection.value}"`);
});

// GeoJSON and a group ----------------------------------------------------

geojsonPopup.contentOf = ({ feature }) => feature?.properties?.["name"];
geojson.addEventListener("click", ({ layer }) => {
  addLogEntry(`clicked ${layer.feature?.properties?.["name"]} of ${describe(geojson)}`);
});
const geojsonColor = byId("geojson-color", HTMLInputElement);
geojsonColor.addEventListener("input", () => {
  set(geojson, "leafletStyle", { color: geojsonColor.value });
});
checkbox("geojson-dots", (checked) => {
  geojson.pointToLayer = checked
    ? (_, latlng) => new CircleMarker(latlng, { radius: 6 })
    : undefined;
  addLogEntry(`${describe(geojson)}.pointToLayer ${checked ? "is a function" : "is not set"}`);
});
checkbox("geojson-points", (checked) => {
  geojson.filter = checked ? undefined : ({ geometry }) => !geometry.type.endsWith("Point");
  addLogEntry(`${describe(geojson)}.filter ${checked ? "is not set" : "is a function"}`);
});

group.addEventListener("click", ({ layer }) => {
  const clicked = [...group.children].find(
    (child) => "leaflet" in child && child.leaflet === layer,
  );
  addLogEntry(`clicked ${clicked ? describe(clicked) : "?"} in ${describe(group)}`);
});
const groupPane = group.parentElement;
checkbox("group-shown", (checked) => {
  if (checked) {
    groupPane?.append(group);
  } else {
    group.remove();
  }
  addLogEntry(`${checked ? "added" : "removed"} ${describe(group)}`);
});

// Controls ---------------------------------------------------------------

const legendPosition = byId("legend-position", HTMLSelectElement);
legendPosition.addEventListener("change", () => {
  legend.setAttribute("position", legendPosition.value);
  addLogEntry(`${describe(legend)} position="${legendPosition.value}"`);
});
checkbox("scale-imperial", (checked) => set(scale, "imperial", checked));

const zoomControl = document.createElement("leaflet-zoom-control");
zoomControl.position = "bottomright";
checkbox("own-zoom", (checked) => {
  if (checked) {
    map.append(zoomControl);
  } else {
    zoomControl.remove();
  }
  addLogEntry(`${checked ? "added" : "removed"} ${describe(zoomControl)}`);
});

// Layers control ---------------------------------------------------------

checkbox("layers-collapsed", (checked) => set(layers, "collapsed", checked));
checkbox("layers-sorted", (checked) => set(layers, "sortLayers", checked));

const markerShown = byId("marker-shown", HTMLInputElement);
markerShown.addEventListener("change", () => {
  marker.hidden = !markerShown.checked;
});
new MutationObserver((changes) => {
  for (const { target } of changes) {
    if (target instanceof HTMLElement) {
      addLogEntry(`${describe(target)} ${target.hidden ? "is hidden" : "is shown"}`);
    }
  }
  markerShown.checked = !marker.hidden;
}).observe(map, { attributeFilter: ["hidden"], subtree: true });
