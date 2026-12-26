import type { PluginContract } from "@map-worker/core";
import type { ViewMessage } from "./view.js";

export interface KmlContract extends PluginContract {
  readonly options: {
    /** The name of the layer. */
    readonly name: string;
    /** The URL of the KML file. */
    readonly url: string;
  };
  readonly messages: ViewMessage;
  readonly requests: {
    readonly "kml:stats": {
      readonly message: object;
      /** What there is, and what the last image had and how long it took, in milliseconds. */
      readonly answer: {
        readonly faces: number;
        readonly drawn: number;
        readonly placingMs: number;
        readonly paintingMs: number;
      };
    };
  };
}
