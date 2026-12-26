/** Shows the poles on the satellite images of NASA, with shapes that a world map cuts in two. */
import { CircleMarker, LeafletMap, Polygon, WMSTileLayer } from "leaflet";
import { createProj4CRS } from "../src/index.js";
import { type DemoProjection, PROJECTIONS } from "./projections.js";

/** Finds an element by id, failing loudly if the page and script disagree. */
function byId<T extends Element>(id: string, type: abstract new (...args: never[]) => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new TypeError(`#${id} should be a ${type.name}`);
  }
  return element;
}

const select = byId("projection", HTMLSelectElement);
const position = byId("position", HTMLOutputElement);
let map: LeafletMap | undefined;

function show({ code, options, center, capes, ring, across }: DemoProjection): void {
  map?.remove();
  const shown = new LeafletMap("map", { crs: createProj4CRS(code, options), center, zoom: 1.5 });
  map = shown;
  new WMSTileLayer(
    `https://gibs.earthdata.nasa.gov/wms/${code.replace(":", "").toLowerCase()}/best/wms.cgi`,
    {
      layers: "BlueMarble_NextGeneration,Coastlines,Graticule",
      version: "1.3.0",
      attribution: "NASA EOSDIS GIBS",
    },
  ).addTo(shown);
  new Polygon(
    Array.from({ length: 120 }, (_, i) => [ring, i * 3 - 180] as const),
    { color: "deepskyblue", weight: 2 },
  ).addTo(shown);
  new Polygon([...across], { color: "orange", weight: 2 }).addTo(shown);
  for (const [name, place] of Object.entries(capes)) {
    new CircleMarker(place, { radius: 6, color: "red", fill: false })
      .bindTooltip(name, { permanent: true, direction: "right" })
      .addTo(shown);
  }
  shown.on("pointermove", ({ latlng: { lat, lng } }) => {
    position.value = `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
  });
}

function showSelected(): void {
  const projection = PROJECTIONS[select.selectedIndex];
  if (projection) {
    show(projection);
  }
}

select.append(...PROJECTIONS.map(({ title }) => new Option(title)));
select.addEventListener("change", showSelected);
showSelected();
