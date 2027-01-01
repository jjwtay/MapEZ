import { Point } from "leaflet";
import { isRecord } from "../is-record.js";
import type { TileLevel } from "../map-grid.js";
import { ServerError, withLogin } from "../logins/request.js";

/** The parameters of a request. */
export type Parameters = Readonly<Record<string, string | number | boolean>>;

/** A layer inside of a service. */
export interface Sublayer {
  readonly id: number;
  readonly name: string;
  /** The layers in it, if it is a group. */
  readonly children: readonly number[];
  /** Is shown up to this scale, such as 50000 for 1:50000. `0` is without a limit. */
  readonly minScale: number;
  /** Is shown from this scale on. `0` is without a limit. */
  readonly maxScale: number;
}

/** Ready-made tiles at one scale. */
export interface ServiceLevel extends TileLevel {
  /** The number that the service has for it. */
  readonly level: number;
}

/** The ready-made tiles of a service. */
export interface TileScheme {
  readonly wkid: number;
  /** The levels that there are tiles of. */
  readonly levels: readonly ServiceLevel[];
}

/** What a service says about itself. */
export interface ServiceInfo {
  /** What it can do, such as `Query`. */
  readonly capabilities: readonly string[];
  /** Where its data is from, as text. */
  readonly copyright: string;
  /** How large an image can be, in pixels. */
  readonly maxSize: Point;
  /** From top to bottom. */
  readonly sublayers: readonly Sublayer[];
  /** The names of the bands of an image service, if it has them. */
  readonly bands: readonly string[];
  readonly tiles: TileScheme | undefined;
}

// Requests -----------------------------------------------------------------

/** The URL of a service, or of something in it. What is in the query of the service, such as a token, stays. */
export function serviceUrl(service: string, path: string, parameters: Parameters): string {
  const url = new URL(service, document.baseURI);
  url.pathname = url.pathname.replace(/\/+$/, "") + path;
  for (const [name, value] of Object.entries(parameters)) {
    url.searchParams.set(name, String(value));
  }
  return url.href;
}

/** The address of the server that has a service, without the query. */
export function serverOf(service: string): string {
  const { origin, pathname } = new URL(service, document.baseURI);
  return (origin + pathname.replace(/\/rest(\/.*)?$/i, "")).replace(/\/+$/, "");
}

/**
 * The error in an answer. ArcGIS gives most of them as JSON with the HTTP status 200.
 *
 * @param status - The HTTP status if it is one of an error, for an answer without a code.
 */
export function errorIn(answer: unknown, status?: number): ServerError | undefined {
  const error = isRecord(answer) ? answer["error"] : undefined;
  if (!isRecord(error)) {
    return undefined;
  }
  // The details often have the reason, and often only the message again. Some are only a text.
  const texts = [error["message"], error["details"] ?? []].flat().map(String);
  const message = [...new Set(texts.filter((text) => text !== ""))].join(" ");
  const code = Number(error["code"]) || status;
  return new ServerError(`The ArcGIS server has an error: ${message} (${code})`, { code });
}

/** Reads JSON, or gives `undefined` for anything else. */
export function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Throws for an answer that is an error by its HTTP status. */
async function check(response: Response): Promise<void> {
  const { ok, status } = response;
  if (!ok) {
    throw (
      errorIn(parse(await response.text()), status) ??
      new ServerError(`The ArcGIS server answers with HTTP status ${status}`, { status })
    );
  }
}

/** Asks for JSON. */
export const loadJson = (
  url: string,
  signal: AbortSignal | undefined,
): Promise<Readonly<Record<string, unknown>>> =>
  withLogin(url, signal, async (response) => {
    await check(response);
    const answer = parse(await response.text());
    const error = errorIn(answer);
    if (error) {
      throw error;
    }
    if (!isRecord(answer)) {
      throw new Error("The ArcGIS server does not answer in JSON. Is the url that of a service?");
    }
    return answer;
  });

/** Asks for the file of an image, which can still be something else than an image. */
export const loadFile = (url: string, signal: AbortSignal): Promise<Blob> =>
  withLogin(url, signal, async (response) => {
    await check(response);
    const file = await response.blob();
    // An error can have the type of the image that was asked for, but no image starts like this.
    const error = (await file.slice(0, 1).text()) === "{" && errorIn(parse(await file.text()));
    if (error) {
      throw error;
    }
    return file;
  });

/** Asks for an image. */
export async function loadImage(url: string, signal: AbortSignal): Promise<ImageBitmap> {
  const file = await loadFile(url, signal);
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error(`The ArcGIS server does not answer with an image, but with ${file.type}`);
  }
}

// The description ----------------------------------------------------------

const numberOf = (value: unknown, otherwise: number): number =>
  typeof value === "number" ? value : otherwise;

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

const recordsOf = (value: unknown): readonly Readonly<Record<string, unknown>>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** Web mercator has had several numbers. */
const WEB_MERCATOR = new Set([102100, 102113, 900913]);

const wkidOf = (system: Readonly<Record<string, unknown>>): number => {
  const wkid = numberOf(system["latestWkid"], numberOf(system["wkid"], 0));
  return WEB_MERCATOR.has(wkid) ? 3857 : wkid;
};

/** How far two scales can be apart and still be the same, since servers round them. */
const SAME_SCALE = 1.01;

/** Whether something with limits is shown at a scale. */
export const isShownAt = (
  { minScale, maxScale }: Pick<Sublayer, "minScale" | "maxScale">,
  scale: number,
): boolean =>
  (minScale === 0 || scale <= minScale * SAME_SCALE) &&
  (maxScale === 0 || scale * SAME_SCALE >= maxScale);

function tilesOf(service: Readonly<Record<string, unknown>>): TileScheme | undefined {
  const info = service["tileInfo"];
  if (service["singleFusedMapCache"] !== true || !isRecord(info)) {
    return undefined;
  }
  // The tiles of some image services are numbers, such as heights, which no browser can show.
  if (/^(lerc|cntz)/i.test(String(info["format"]))) {
    return undefined;
  }
  const origin = recordOf(info["origin"]);
  // A service can list levels that it has no tiles of.
  const limits = {
    minScale: numberOf(service["minScale"], 0),
    maxScale: numberOf(service["maxScale"], 0),
  };
  return {
    wkid: wkidOf(recordOf(info["spatialReference"])),
    levels: recordsOf(info["lods"])
      .filter(({ scale }) => isShownAt(limits, numberOf(scale, 0)))
      .map(({ level, resolution }) => ({
        level: numberOf(level, 0),
        resolution: numberOf(resolution, 0),
        corner: [numberOf(origin["x"], Number.NaN), numberOf(origin["y"], Number.NaN)],
        tileSize: [numberOf(info["cols"], 256), numberOf(info["rows"], 256)],
      })),
  };
}

/** The text of HTML, which some services have links in. */
const textOf = (html: unknown): string =>
  typeof html === "string"
    ? new DOMParser().parseFromString(html, "text/html").body.textContent.trim()
    : "";

/** Reads the description of a service. */
export function serviceInfo(service: Readonly<Record<string, unknown>>): ServiceInfo {
  return {
    capabilities: String(service["capabilities"]).split(","),
    copyright: textOf(service["copyrightText"]),
    maxSize: new Point(
      numberOf(service["maxImageWidth"], 2048),
      numberOf(service["maxImageHeight"], 2048),
    ),
    sublayers: recordsOf(service["layers"]).map((layer) => ({
      id: numberOf(layer["id"], -1),
      name: String(layer["name"]),
      children: Array.isArray(layer["subLayerIds"]) ? layer["subLayerIds"].map(Number) : [],
      minScale: numberOf(layer["minScale"], 0),
      maxScale: numberOf(layer["maxScale"], 0),
    })),
    bands: Array.isArray(service["bandNames"]) ? service["bandNames"].map(String) : [],
    tiles: tilesOf(service),
  };
}

// Sublayers ----------------------------------------------------------------

/** The names in a list, separated by commas. */
const namesIn = (list: string): readonly string[] =>
  list
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");

/** The ids in a list of ids and names of layers. */
export const idsOf = ({ sublayers }: ServiceInfo, list: string): readonly number[] =>
  namesIn(list).map((name) => {
    const found = sublayers.find((layer) => String(layer.id) === name || layer.name === name);
    if (!found) {
      throw new Error(`The ArcGIS service has no layer "${name}"`);
    }
    return found.id;
  });

/** The numbers in a list of numbers and names of bands. */
export const bandsOf = ({ bands }: ServiceInfo, list: string): readonly number[] =>
  namesIn(list).map((name) => {
    // A raster function can have other bands than the service, so each number may be right.
    const number = /^\d+$/.test(name) ? Number(name) : bands.indexOf(name);
    if (number === -1) {
      throw new Error(`The ArcGIS service has no band "${name}"`);
    }
    return number;
  });

/**
 * The layers that are drawn at a scale when some ids are asked for. A group stands for all that is in
 * it, also for what the service hides at first.
 */
export function drawnAt(
  info: ServiceInfo,
  ids: readonly number[],
  scale: number,
): readonly number[] {
  const drawn = ids.flatMap((id) => {
    const layer = info.sublayers.find((one) => one.id === id);
    if (!layer || !isShownAt(layer, scale)) {
      return [];
    }
    return layer.children.length === 0 ? [id] : drawnAt(info, layer.children, scale);
  });
  return [...new Set(drawn)];
}
