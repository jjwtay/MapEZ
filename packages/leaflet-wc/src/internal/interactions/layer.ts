import type { Point } from "leaflet";
import type {
  HitTestContext,
  InteractionPosition,
  InteractionTimes,
  InteractionType,
  InteractiveLayer,
  NoHit,
} from "./types.js";

/** A hit of a layer, which can be told of events. */
export interface Hit {
  readonly layer: Layer;
  readonly value: unknown;
  /**
   * Calls the layer's handler for an event, if it has one.
   *
   * @returns Whether the layer lets the event go on.
   */
  readonly tell: (type: InteractionType, at: InteractionPosition) => boolean;
}

/** A layer of any type of hit. */
export interface Layer extends InteractionTimes {
  readonly element: () => Element | null | undefined;
  readonly takes: (type: InteractionType) => boolean;
  /** Whether it can say what it has drawn. */
  readonly canTell: boolean;
  /** Whether it has drawn something at a place, or `undefined` when it cannot tell. */
  readonly isDrawnAt: (at: InteractionPosition) => boolean | undefined;
  /** Whether every event goes on to the layers below. */
  readonly passesOn: boolean;
  /** Asks the layer. An error is one that it throws, or that its promise is rejected with. */
  readonly ask: (
    point: Point,
    context: HitTestContext,
  ) => Hit | undefined | Promise<Hit | undefined>;
}

const isPromise = <T>(answer: T | PromiseLike<T>): answer is PromiseLike<T> =>
  typeof answer === "object" &&
  answer !== null &&
  "then" in answer &&
  typeof answer.then === "function";

/**
 * Hides the type of a layer's hits, so that layers of all types can be in one list. All of the layer
 * is read when it is needed, since it can change.
 */
export function layerOf<Value>(
  source: InteractiveLayer<Value>,
  onError: (error: unknown) => void,
): Layer {
  const hitOf = (value: Value | NoHit): Hit | undefined => {
    if (value === undefined || value === null || value === false) {
      return undefined;
    }
    return {
      layer,
      value,
      tell(type, at) {
        let goesOn = layer.passesOn;
        const passOn = (): void => {
          goesOn = true;
        };
        try {
          source.on[type]?.({ ...at, type, hit: value, passOn });
        } catch (error) {
          onError(error);
        }
        return goesOn;
      },
    };
  };
  const layer: Layer = {
    element: () => (typeof source.element === "function" ? source.element() : source.element),
    takes: (type) => source.on[type] !== undefined,
    get canTell() {
      return source.isDrawnAt !== undefined;
    },
    isDrawnAt(at) {
      try {
        return source.isDrawnAt?.(at.containerPoint, at);
      } catch (error) {
        onError(error);
        return undefined;
      }
    },
    ask(point, context) {
      if (layer.isDrawnAt(context) === false) {
        return undefined;
      }
      const answer = source.hitTest(point, context);
      return isPromise(answer) ? Promise.resolve(answer).then(hitOf) : hitOf(answer);
    },
    get passesOn() {
      return source.passesOn === true;
    },
    get yieldAfter() {
      return source.yieldAfter;
    },
    get giveUpAfter() {
      return source.giveUpAfter;
    },
  };
  return layer;
}
