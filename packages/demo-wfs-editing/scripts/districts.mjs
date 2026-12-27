/**
 * Copies the file with the districts of the world, which `npm run data` of
 * `@mapez/demo-polygons-plugin` makes: `npm run data:districts -w @mapez/demo-wfs-editing`.
 * With `-- <file>`, it copies one from another place.
 */
import { copyFile, mkdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const made = new URL("../../leaflet-wc/demo/public/data/districts.bin", import.meta.url);
const source = process.argv[2] ?? fileURLToPath(made);
const folder = fileURLToPath(new URL("../public/data/", import.meta.url));

await mkdir(folder, { recursive: true });
await copyFile(source, `${folder}districts.bin`);
const { size } = await stat(`${folder}districts.bin`);
console.log(`districts.bin: ${Math.round(size / 1e6)} MB`);
