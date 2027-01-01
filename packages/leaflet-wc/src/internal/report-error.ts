import type { Evented, LeafletEvent } from "leaflet";

/** The event of a layer that could not do something. */
export interface ErrorEvents {
  error: LeafletEvent & { readonly error: unknown };
}

/** Tells those who listen to the errors of a layer, or else the console. */
export function reportError(layer: Evented<object, ErrorEvents>, error: unknown): void {
  if (layer.listens("error", true)) {
    layer.fire("error", { error }, true);
  } else {
    console.error(error);
  }
}
