import { TrustedServers } from "cesium";

/** What requests have in common with those of CesiumJS for the images of a server. */
export const requestInit = (url: string, signal?: AbortSignal): RequestInit => ({
  ...(signal && { signal }),
  ...(TrustedServers.contains(new URL(url, document.baseURI).href) && { credentials: "include" }),
});
