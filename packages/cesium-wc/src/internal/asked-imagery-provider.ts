import type { LayerFeature, PartOfImage, ReadInfo } from "@mapez/client-core";
import {
  type GlobeTile,
  ServerImageryProvider,
  type ServerTiles,
} from "./server-imagery-provider.js";

/** What to ask a server. */
export interface Question {
  readonly infoFormat: string | undefined;
  readonly queryLayers: readonly string[] | undefined;
  readonly featureCount: number | undefined;
  readonly readInfo: ReadInfo | undefined;
  readonly signal: AbortSignal | undefined;
}

/** The features of a server, or `undefined` at once when it cannot say any. */
export type Answer = Promise<readonly LayerFeature[]> | undefined;

/** Asks what is at a place in an image. */
export type Ask = (tile: GlobeTile, at: PartOfImage, question: Question) => Answer;

/** Shows images by their addresses, and knows how to ask about them. */
export class AskedImageryProvider extends ServerImageryProvider {
  readonly #ask: Ask;

  constructor(tiles: ServerTiles, ask: Ask) {
    super(tiles);
    this.#ask = ask;
  }

  /** Asks what is at a place in a tile, or gives `undefined` where the server has no image. */
  ask(tile: GlobeTile, at: PartOfImage, question: Question): Answer {
    return this.hasImageOf(tile) ? this.#ask(tile, at, question) : undefined;
  }
}
