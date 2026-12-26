/**
 * Downloads the polygons of the demo, and packs them into files that the plugin reads:
 * `npm run data -w @mapez/demo-polygons-plugin`. They are not committed.
 *
 * - The districts of the world: geoBoundaries CGAZ ADM2, CC BY 4.0 and ODbL.
 * - The block groups of the United States: the cartographic boundary files of the US Census
 *   Bureau, in the public domain.
 * - The outlines of the countries: Natural Earth 1:50m, in the public domain.
 */
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { encode, PolygonPacker } from "../dist/internal/polygon-set.js";
import { readShapefile } from "./shapefile.mjs";

const CACHE = new URL("../../../node_modules/.cache/mapez-demo/", import.meta.url);
const OUT = new URL("../../leaflet-wc/demo/public/data/", import.meta.url);

/** Downloads a file, unless it is there. A download that breaks off leaves nothing behind. */
async function download(url, name) {
  const file = new URL(name, CACHE);
  if (!existsSync(file)) {
    console.log(`Downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok || !response.body) {
      throw new Error(`${url} answered with status ${response.status}`);
    }
    const part = new URL(`${name}.part`, CACHE);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(part));
    await rename(part, file);
  }
  return file;
}

async function save(name, packer) {
  const set = packer.finish();
  const file = new URL(name, OUT);
  await writeFile(file, encode(set));
  const [polygons, points] = [set.areas.length, set.positions.length / 2];
  console.log(
    `${fileURLToPath(file)}: ${set.names.length} areas, ${polygons} polygons, ${points} points`,
  );
}

/** The file has a feature on each line, and is too large to read as one JSON document. */
async function packDistricts() {
  const file = await download(
    "https://github.com/wmgeolab/geoBoundaries/raw/main/releaseData/CGAZ/geoBoundariesCGAZ_ADM2.geojson",
    "adm2.geojson",
  );
  const packer = new PolygonPacker();
  for await (const line of createInterface({ input: createReadStream(file) })) {
    if (/^\s*\{\s*"type":\s*"Feature",/.test(line)) {
      const { properties, geometry } = JSON.parse(line.trim().replace(/,$/, ""));
      if (geometry) {
        packer.add({
          name: `${properties.shapeName ?? "Without a name"} (${properties.shapeGroup})`,
          polygons: geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates,
        });
      }
    }
  }
  await save("districts.bin", packer);
}

async function packBlockGroups() {
  const file = await download(
    "https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_bg_500k.zip",
    "block-groups.zip",
  );
  const packer = new PolygonPacker();
  for (const { properties, rings } of readShapefile(await readFile(file))) {
    const { NAMELSAD, NAMELSADCO, STUSPS } = properties;
    packer.add({ name: `${NAMELSAD}, ${NAMELSADCO}, ${STUSPS}`, polygons: [rings] });
  }
  await save("block-groups.bin", packer);
}

await Promise.all([mkdir(CACHE, { recursive: true }), mkdir(OUT, { recursive: true })]);
/** Only the rings, with two decimals: that is a kilometer, and finer than the data. */
async function packCountries() {
  const file = await download(
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
    "countries.geojson",
  );
  const { features } = JSON.parse(await readFile(file, "utf8"));
  const rings = features.flatMap(({ geometry: { type, coordinates } }) =>
    type === "Polygon" ? coordinates : coordinates.flat(),
  );
  const rounded = rings.map((ring) =>
    ring.map((position) => position.map((degrees) => Math.round(degrees * 100) / 100)),
  );
  await writeFile(new URL("countries.json", OUT), JSON.stringify(rounded));
}

await packCountries();
await packDistricts();
await packBlockGroups();
