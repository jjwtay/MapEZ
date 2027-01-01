import type { DoneCallback } from "leaflet";

/** A tile where a server has none. Its pixels can be read, and say that nothing is drawn there. */
export function emptyTile(done: DoneCallback): HTMLElement {
  const tile = document.createElement("canvas");
  tile.width = 1;
  tile.height = 1;
  queueMicrotask(() => done(undefined, tile));
  return tile;
}
