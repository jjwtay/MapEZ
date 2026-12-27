/** Downloads the provinces and cities of Natural Earth, and keeps what the demo needs of them. */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SOURCE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson";
const folder = fileURLToPath(new URL("../public/data/", import.meta.url));

/** Three decimals are about 100 meters, which is more exact than the data is. */
const round = (value) => Math.round(value * 1000) / 1000;
const roundPoint = ([x, y]) => [round(x), round(y)];

/** A ring without points that became the same, or `undefined` when no area is left. */
function roundRing(ring) {
  const points = ring
    .map(roundPoint)
    .filter(([x, y], i, all) => i === 0 || x !== all[i - 1][0] || y !== all[i - 1][1]);
  return points.length < 4 ? undefined : points;
}

function roundPolygon([outer, ...holes]) {
  const ring = roundRing(outer);
  return ring && [ring, ...holes.map(roundRing).filter(Boolean)];
}

function roundArea({ type, coordinates }) {
  const polygons = (type === "Polygon" ? [coordinates] : coordinates)
    .map(roundPolygon)
    .filter(Boolean);
  return polygons.length === 1
    ? { type: "Polygon", coordinates: polygons[0] }
    : { type: "MultiPolygon", coordinates: polygons };
}

async function load(name) {
  console.log(`Downloading ${name}…`);
  const response = await fetch(`${SOURCE}/${name}.geojson`);
  if (!response.ok) {
    throw new Error(`${response.status} for ${response.url}`);
  }
  return (await response.json()).features;
}

async function save(name, features) {
  const text = JSON.stringify({
    type: "FeatureCollection",
    features: features.map((feature, i) => ({ type: "Feature", id: i + 1, ...feature })),
  });
  await writeFile(`${folder}${name}.geojson`, text);
  console.log(`${name}: ${features.length} features, ${(text.length / 1e6).toFixed(1)} MB`);
}

await mkdir(folder, { recursive: true });
const provinces = await load("ne_10m_admin_1_states_provinces");
await save(
  "provinces",
  provinces
    .map(({ geometry, properties: { name, admin, type_en: kind } }) => ({
      geometry: roundArea(geometry),
      properties: { name, country: admin, kind },
    }))
    .filter(({ geometry }) => geometry.coordinates.length > 0),
);
const cities = await load("ne_10m_populated_places_simple");
await save(
  "cities",
  cities.map(({ geometry, properties: { name, adm0name, pop_max: people } }) => ({
    geometry: { type: "Point", coordinates: roundPoint(geometry.coordinates) },
    properties: { name, country: adm0name, people },
  })),
);
