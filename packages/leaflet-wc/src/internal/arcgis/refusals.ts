import { type LoginReason, RefusedError } from "@mapez/arcgis-client";
import type { Evented } from "leaflet";
import { type ErrorEvents, reportError } from "../report-error.js";

/** What a layer knows of the login that its server wants. */
export class Refusals {
  /** Why the layer shows nothing, if that is because it needs a login. */
  reason: LoginReason | undefined;
  /** Is told when the server wants a login. Says whether somebody takes care of it. */
  onRefused: ((reason: LoginReason) => boolean) | undefined;

  /** Tells that the server wants a login, if that is the error. Says whether somebody takes care of it. */
  tell(error: unknown): boolean {
    return error instanceof RefusedError && this.onRefused?.(error.reason) === true;
  }

  /** Tells an error of what the layer shows. */
  fail(layer: Evented<object, ErrorEvents>, error: unknown): void {
    if (error instanceof RefusedError) {
      this.reason = error.reason;
    }
    if (!this.tell(error)) {
      reportError(layer, error);
    }
  }
}
