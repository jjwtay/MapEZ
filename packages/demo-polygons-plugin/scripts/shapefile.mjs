/** Reads the polygons of a zipped shapefile: only what the files of the US Census Bureau need. */
import { inflateRawSync } from "node:zlib";

const END_OF_DIRECTORY = 0x06054b50;
const POLYGON = 5;

/** The content of the file in a zip whose name ends with `extension`. */
function unzip(zip, extension) {
  const end = zip.lastIndexOf(Buffer.from(Uint32Array.of(END_OF_DIRECTORY).buffer));
  let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i -= 1) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const header = zip.readUInt32LE(at + 42);
    if (zip.toString("utf8", at + 46, at + 46 + nameLength).endsWith(extension)) {
      const start = header + 30 + zip.readUInt16LE(header + 26) + zip.readUInt16LE(header + 28);
      const content = zip.subarray(start, start + size);
      return method === 0 ? content : inflateRawSync(content);
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`There is no ${extension} in the zip`);
}

/** The rows of a dBASE file. */
function* rowsOf(dbf) {
  const [count, start, length] = [dbf.readUInt32LE(4), dbf.readUInt16LE(8), dbf.readUInt16LE(10)];
  const fields = [];
  let offset = 1;
  for (let at = 32; dbf[at] !== 0x0d; at += 32) {
    const name = dbf.toString("latin1", at, at + 11).replace(/\0.*$/, "");
    fields.push({ name, offset, length: dbf[at + 16] });
    offset += dbf[at + 16];
  }
  for (let row = 0; row < count; row += 1) {
    const at = start + row * length;
    yield Object.fromEntries(
      fields.map((field) => [
        field.name,
        dbf.toString("utf8", at + field.offset, at + field.offset + field.length).trim(),
      ]),
    );
  }
}

/** Gives the attributes and the rings of each record that has a polygon. */
export function* readShapefile(zip) {
  const shp = unzip(zip, ".shp");
  let at = 100;
  for (const properties of rowsOf(unzip(zip, ".dbf"))) {
    const content = at + 8;
    if (shp.readInt32LE(content) === POLYGON) {
      const [ringCount, pointCount] = [
        shp.readInt32LE(content + 36),
        shp.readInt32LE(content + 40),
      ];
      const points = content + 44 + 4 * ringCount;
      const starts = Array.from({ length: ringCount }, (_, i) =>
        shp.readInt32LE(content + 44 + 4 * i),
      );
      const rings = starts.map((start, i) =>
        Array.from({ length: (starts[i + 1] ?? pointCount) - start }, (_, j) => {
          const point = points + 16 * (start + j);
          return [shp.readDoubleLE(point), shp.readDoubleLE(point + 8)];
        }),
      );
      yield { properties, rings };
    }
    at = content + 2 * shp.readInt32BE(at + 4);
  }
}
