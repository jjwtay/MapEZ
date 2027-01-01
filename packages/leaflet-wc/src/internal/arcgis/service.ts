import { Point } from "leaflet";
import { isRecord } from "../is-record.js";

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

/** The ready-made tiles of a service. */
export interface TileScheme {
  readonly wkid: number;
  readonly origin: Point;
  readonly size: Point;
  /** The levels that there are tiles of. */
  readonly levels: readonly { readonly level: number; readonly resolution: number }[];
}

/** What a service says about itself. */
export interface ServiceInfo {
  /** Whether it says what is at a place. */
  readonly canIdentify: boolean;
  /** Where its data is from, as text. */
  readonly copyright: string;
  /** How large an image can be, in pixels. */
  readonly maxSize: Point;
  /** From top to bottom. */
  readonly sublayers: readonly Sublayer[];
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

/** The error in an answer. ArcGIS gives most of them as JSON with the HTTP status 200. */
function errorIn(answer: unknown): Error | undefined {
  const error = isRecord(answer) ? answer["error"] : undefined;
  return isRecord(error)
    ? new Error(
        `The ArcGIS server has an error: ${String(error["message"])} (${String(error["code"])})`,
      )
    : undefined;
}

/** Reads JSON, or gives `undefined` for anything else. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function load(url: string, signal: AbortSignal | undefined): Promise<Response> {
  const response = await fetch(url, signal ? { signal } : {});
  if (!response.ok) {
    throw (
      errorIn(parse(await response.text())) ??
      new Error(`The ArcGIS server answers with HTTP status ${response.status}`)
    );
  }
  return response;
}

/** Asks for JSON. */
export async function loadJson(
  url: string,
  signal: AbortSignal | undefined,
): Promise<Readonly<Record<string, unknown>>> {
  const response = await load(url, signal);
  const answer = parse(await response.text());
  const error = errorIn(answer);
  if (error) {
    throw error;
  }
  if (!isRecord(answer)) {
    throw new Error("The ArcGIS server does not answer in JSON. Is the url that of a service?");
  }
  return answer;
}

/** Asks for an image. */
export async function loadImage(url: string, signal: AbortSignal): Promise<ImageBitmap> {
  const response = await load(url, signal);
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) {
    throw (
      errorIn(parse(await blob.text())) ??
      new Error(`The ArcGIS server answers in ${blob.type}, and not with an image`)
    );
  }
  return createImageBitmap(blob);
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
  const origin = recordOf(info["origin"]);
  // A service can list levels that it has no tiles of.
  const limits = {
    minScale: numberOf(service["minScale"], 0),
    maxScale: numberOf(service["maxScale"], 0),
  };
  return {
    wkid: wkidOf(recordOf(info["spatialReference"])),
    origin: new Point(numberOf(origin["x"], Number.NaN), numberOf(origin["y"], Number.NaN)),
    size: new Point(numberOf(info["cols"], 256), numberOf(info["rows"], 256)),
    levels: recordsOf(info["lods"])
      .filter(({ scale }) => isShownAt(limits, numberOf(scale, 0)))
      .map(({ level, resolution }) => ({
        level: numberOf(level, 0),
        resolution: numberOf(resolution, 0),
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
    canIdentify: String(service["capabilities"]).split(",").includes("Query"),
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
    tiles: tilesOf(service),
  };
}

// Sublayers ----------------------------------------------------------------

/** The ids in a list of ids and names, separated by commas. */
export function idsOf({ sublayers }: ServiceInfo, list: string): readonly number[] {
  const names = list.split(",").map((name) => name.trim());
  return names
    .filter((name) => name !== "")
    .map((name) => {
      const found = sublayers.find((layer) => String(layer.id) === name || layer.name === name);
      if (!found) {
        throw new Error(`The ArcGIS service has no layer "${name}"`);
      }
      return found.id;
    });
}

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
