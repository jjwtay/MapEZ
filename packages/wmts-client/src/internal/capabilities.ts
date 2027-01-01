import type { RequestParameters } from "@mapez/client-core";
import { parseCapabilities, ServerExceptionError } from "@wmts-ts/parser";
import { getCapabilitiesUrl } from "@wmts-ts/request";
import { domParserAdapter } from "@xmlez/adapter-domparser";
import type { LoadCapabilitiesOptions, WMTSCapabilities } from "../types.js";

/** The address of the description, for that of a server or of the description itself. */
function capabilitiesUrl(url: string, params: RequestParameters): string {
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

async function load(url: string, init: RequestInit | undefined): Promise<WMTSCapabilities> {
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
const descriptions = new Map<string, WeakRef<Promise<WMTSCapabilities>>>();

/**
 * Loads the description of a server. It is loaded once for all who have it at the same time, so keep
 * the promise for as long as you need the description. Some have several megabytes.
 *
 * @param url - The address of the server, or of the description itself.
 * @param options - Other parameters, and how to fetch it.
 * @returns The description, for {@link chooseTiles}.
 * @throws When the server cannot be asked, or does not answer with a description. The promise is
 * rejected.
 */
export function loadCapabilities(
  url: string,
  { params = {}, init }: LoadCapabilitiesOptions = {},
): Promise<WMTSCapabilities> {
  const address = capabilitiesUrl(url, params);
  const key = `${init?.credentials} ${address}`;
  const known = descriptions.get(key)?.deref();
  if (known) {
    return known;
  }
  const loading = load(address, init);
  descriptions.set(key, new WeakRef(loading));
  loading.catch(() => descriptions.delete(key));
  return loading;
}
