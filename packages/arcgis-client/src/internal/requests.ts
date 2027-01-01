import { isRecord } from "./is-record.js";
import type { RequestParameters } from "@mapez/client-core";
import type { LoadImageOptions, LoadOptions } from "../types.js";
import { ServerError, withLogin } from "./logins/request.js";

/** The URL of a service, or of something in it. What is in the query of the service, such as a token, stays. */
export function serviceUrl(service: string, path: string, parameters: RequestParameters): string {
  const url = new URL(service, document.baseURI);
  url.pathname = url.pathname.replace(/\/+$/, "") + path;
  for (const [name, value] of Object.entries(parameters)) {
    url.searchParams.set(name, String(value));
  }
  return url.href;
}

/**
 * The address of the server that has a service, such as for {@link logIn}.
 *
 * @param service - The address of the service.
 * @returns The part before `/rest`, without the query.
 */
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

/**
 * Loads the file of an image, along with the login for its server, such as of a tile. It can still be
 * something else than an image.
 *
 * @param url - The address, of `imageUrl` or `tileUrl` of an {@link ArcGISMap} or an
 * {@link ArcGISImage}.
 * @param options - How to load it.
 * @returns The file.
 * @throws When the server cannot be asked or has an error, or {@link RefusedError} when it wants
 * another login. The promise is rejected.
 */
export const loadFile = (url: string, { signal }: LoadOptions = {}): Promise<Blob> =>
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

/**
 * Loads an image, along with the login for its server.
 *
 * @param url - The address, of `imageUrl` or `tileUrl` of an {@link ArcGISMap} or an
 * {@link ArcGISImage}.
 * @param options - How to load and to make it.
 * @returns The image.
 * @throws When the server cannot be asked, has an error or gives no image, or {@link RefusedError}
 * when it wants another login. The promise is rejected.
 */
export async function loadImage(
  url: string,
  { signal, bitmap }: LoadImageOptions = {},
): Promise<ImageBitmap> {
  const file = await loadFile(url, { signal });
  try {
    return await createImageBitmap(file, bitmap);
  } catch {
    throw new Error(`The ArcGIS server does not answer with an image, but with ${file.type}`);
  }
}
