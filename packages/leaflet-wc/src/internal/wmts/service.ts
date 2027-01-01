import { type CRS, LatLngBounds } from "leaflet";
import {
  layersOf,
  parseCapabilities,
  ServerExceptionError,
  tileGridOf,
  tileSourceOf,
} from "@wmts-ts/parser";
import { getCapabilitiesUrl, type TileSource } from "@wmts-ts/request";
import { domParserAdapter } from "@xmlez/adapter-domparser";
import type { FittingTiles } from "../map-grid.js";
import { fitGrid } from "../tile-grids.js";
import type { Values, WMTSOptions } from "./options.js";

type Capabilities = ReturnType<typeof parseCapabilities>;
type Layer = ReturnType<typeof layersOf>[number];
type Grid = TileSource["grid"];
type Level = Grid["levels"][number];

/** The tiles of a layer that fit to a map. */
export interface WMTSTiles {
  readonly source: TileSource;
  readonly fitting: FittingTiles<Level>;
  /** The formats in which the server says what is at a place. */
  readonly infoFormats: readonly string[];
  /** Where the layer is, as far as the server says it in a way that Leaflet can use. */
  readonly bounds: LatLngBounds | undefined;
}

// The description ----------------------------------------------------------

/** The address of the description, for that of a server or of the description itself. */
export function capabilitiesUrl(url: string, params: Values = {}): string {
  const address = new URL(url, document.baseURI);
  const isDescription =
    address.pathname.toLowerCase().endsWith(".xml") ||
    [...address.searchParams.keys()].some((name) => name.toLowerCase() === "request");
  if (!isDescription) {
    return getCapabilitiesUrl(address, { params });
  }
  for (const [name, value] of Object.entries(params)) {
    address.searchParams.set(name, String(value));
  }
  return address.href;
}

async function load(url: string, init: RequestInit): Promise<Capabilities> {
  try {
    const response = await fetch(url, init);
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`The server answers with HTTP status ${response.status}`);
    }
    return parseCapabilities(text, domParserAdapter);
  } catch (cause) {
    const reasons =
      cause instanceof ServerExceptionError
        ? cause.exceptions.flatMap(({ code = "", texts }) => (texts.length > 0 ? texts : [code]))
        : [cause instanceof Error ? cause.message : String(cause)];
    throw new Error(`The WMTS server cannot be used: ${reasons.join(" ")} (${url})`, { cause });
  }
}

/** The descriptions that are used or on their way. Some have several megabytes. */
const descriptions = new Map<string, WeakRef<Promise<Capabilities>>>();

/** Loads the description of a server, once for all layers that have it at the same time. */
export function loadCapabilities(url: string, init: RequestInit): Promise<Capabilities> {
  const key = `${init.credentials} ${url}`;
  const known = descriptions.get(key)?.deref();
  if (known) {
    return known;
  }
  const loading = load(url, init);
  descriptions.set(key, new WeakRef(loading));
  loading.catch(() => descriptions.delete(key));
  return loading;
}

// The tiles ----------------------------------------------------------------

/** How many names a message has at most. */
const MANY = 20;

function layerOf(capabilities: Capabilities, name: string): Layer {
  const layers = layersOf(capabilities);
  const found = layers.find(({ Identifier }) => Identifier.value === name);
  if (!found) {
    const others =
      layers.length > MANY
        ? `but ${layers.length} others`
        : `only ${layers.map(({ Identifier }) => `"${Identifier.value}"`).join(", ")}`;
    throw new Error(`The WMTS server has no layer "${name}", ${others}`);
  }
  return found;
}

/** The format to ask for when none is given: the first one of an image. */
function imageFormat({ Identifier, Format }: Layer): string {
  const found = Format.find((format) => format.startsWith("image/"));
  if (found === undefined) {
    throw new Error(
      `The layer "${Identifier.value}" has no images, only ${Format.join(" and ") || "nothing"}`,
    );
  }
  return found;
}

/** The grids of a layer. Those in a system that is not known are left out as long as there are others. */
function gridsOf(capabilities: Capabilities, sets: readonly string[]): readonly Grid[] {
  const problems: unknown[] = [];
  const grids = sets.flatMap((set) => {
    try {
      return [tileGridOf(capabilities, set)];
    } catch (error) {
      problems.push(error);
      return [];
    }
  });
  if (grids.length === 0 && problems.length > 0) {
    throw problems[0];
  }
  return grids;
}

/** The union of the boxes of a layer, if all of them are in one world. */
function boundsOf({ BoundingBox = [] }: Layer): LatLngBounds | undefined {
  const boxes = BoundingBox.filter((box) => box.kind === "WGS84BoundingBox").map(
    ({ LowerCorner: [west = 0, south = 0], UpperCorner: [east = 0, north = 0] }) =>
      ({ west, south, east, north }) as const,
  );
  const isUsable = boxes.every(
    ({ west, south, east, north }) => west >= -180 && west < east && east <= 180 && south < north,
  );
  return boxes.length > 0 && isUsable
    ? new LatLngBounds(
        boxes.flatMap(({ west, south, east, north }) => [
          [south, west],
          [north, east],
        ]),
      )
    : undefined;
}

/**
 * Chooses the tiles of a layer that fit to a map.
 *
 * @throws When the server does not have what is asked for, or nothing that fits to the map.
 */
export function chooseTiles(
  capabilities: Capabilities,
  crs: typeof CRS,
  { layer: name, layerStyle, format, matrixSet, dimensions = {}, params }: WMTSOptions,
): WMTSTiles {
  const layer = layerOf(capabilities, name);
  const sourceFor = (grid: string | Grid): TileSource =>
    tileSourceOf(capabilities, name, {
      grid,
      format: format ?? imageFormat(layer),
      dimensions: Object.fromEntries(
        Object.entries(dimensions).map(([dimension, value]) => [dimension, String(value)]),
      ),
      ...(layerStyle !== undefined && { style: layerStyle }),
    });
  const sets = layer.TileMatrixSetLink.map(({ TileMatrixSet }) => TileMatrixSet);
  const grids = gridsOf(capabilities, matrixSet === undefined ? sets : [matrixSet]);
  const sources = new Map(grids.map((grid) => [grid.id, sourceFor(grid)]));
  const { id, tiles } = fitGrid(
    name,
    crs,
    grids.map((grid) => {
      const limits = sources.get(grid.id)?.limits;
      return {
        id: grid.id,
        crs: grid.crs,
        levels: grid.levels.filter((level) => !limits || Object.hasOwn(limits, level.id)),
      };
    }),
  );
  const source = sources.get(id) ?? sourceFor(id);
  return {
    source: { ...source, ...(params && { params }) },
    fitting: tiles,
    infoFormats: [...(layer.InfoFormat ?? []), ...Object.keys(source.infoTemplates ?? {})],
    bounds: boundsOf(layer),
  };
}
