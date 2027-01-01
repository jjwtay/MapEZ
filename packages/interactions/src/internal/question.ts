import type { Hit, Layer } from "./layer.js";
import type { EventPosition } from "../types.js";

/** What a {@link Question} needs of the registry. */
export interface QuestionHost {
  readonly yieldAfter: number;
  readonly giveUpAfter: number;
  readonly onError: (error: unknown) => void;
  /** Called once, when the event has gone to a layer that keeps it, or is free for the library. */
  readonly onDecided: (isTaken: boolean) => void;
  /** Called once, when no layer is waited for any more. That can be later, but not before. */
  readonly onEnd: () => void;
}

/** A layer that was asked. */
interface Candidate<At extends EventPosition> {
  readonly layer: Layer<At>;
  readonly controller: AbortController;
  readonly timers: Set<ReturnType<typeof setTimeout>>;
  isWaiting: boolean;
  /** Whether it has lost its priority. */
  hasYielded: boolean;
  hit: Hit<At> | undefined;
}

/** Whether nothing below can have the event before this layer has answered. */
const isHolding = <At extends EventPosition>({
  layer,
  isWaiting,
  hasYielded,
}: Candidate<At>): boolean => isWaiting && !hasYielded && !layer.passesOn;

/** The longest time that a timer can have. A longer one would be over at once. */
const MAX_TIME = 2 ** 31 - 1;

/**
 * Finds the layer that gets an event, by asking them from top to bottom. Layers can answer later:
 * all down to the first hit are asked at once, and the event goes to the topmost hit when those above
 * it have answered or taken too long.
 *
 * A layer that lets every event go on holds back none. It is told when it answers, also when the
 * event has gone to a layer below or to the library before that.
 */
export class Question<At extends EventPosition> {
  readonly #type: "click" | "contextmenu";
  readonly #at: At;
  /** The layers that were not asked yet, from top to bottom. */
  readonly #rest: Layer<At>[];
  readonly #isWantedBelow: boolean;
  readonly #host: QuestionHost;
  #asked: Candidate<At>[] = [];
  /** Whether the event has gone to where it goes. Only layers that let it go on can still get it. */
  #isDecided = false;
  #isOver = false;
  /** Whether a layer is being told, which can remove layers or the map meanwhile. */
  #isTelling = false;

  /**
   * @param type - The event.
   * @param at - Where it is.
   * @param layers - The layers to ask, from top to bottom.
   * @param isWantedBelow - Whether something of the library below them wants the event, such as a marker.
   * @param host - The options, and what to tell.
   */
  constructor(
    type: "click" | "contextmenu",
    at: At,
    layers: readonly Layer<At>[],
    isWantedBelow: boolean,
    host: QuestionHost,
  ) {
    this.#type = type;
    this.#at = at;
    this.#rest = [...layers];
    this.#isWantedBelow = isWantedBelow;
    this.#host = host;
  }

  /** Whether a layer is still waited for. */
  get isOpen(): boolean {
    return !this.#isOver;
  }

  /** Asks the layers, and decides if they have all answered at once. */
  start(): void {
    this.#ask();
    this.#decide();
  }

  /** Forgets the event, without telling anything of it. */
  cancel(): void {
    this.#isDecided = true;
    this.#isOver = true;
    for (const candidate of this.#asked) {
      this.#drop(candidate);
    }
  }

  /** Goes on without a layer. */
  leave(layer: Layer<At>): void {
    const index = this.#rest.indexOf(layer);
    if (index >= 0) {
      this.#rest.splice(index, 1);
    }
    const candidate = this.#asked.find((one) => one.layer === layer);
    if (candidate && !this.#isOver) {
      this.#drop(candidate);
      candidate.hit = undefined;
      // While a layer is told, it is not known yet whether the event goes on.
      if (!this.#isTelling) {
        this.#ask();
        this.#decide();
      }
    }
  }

  /** Asks the layers that are left, until there is a hit that stops the event from going further. */
  #ask(): void {
    while (!this.#isDecided && !this.#asked.some(({ hit, layer }) => hit && !layer.passesOn)) {
      const layer = this.#rest.shift();
      if (!layer) {
        return;
      }
      const controller = new AbortController();
      const candidate: Candidate<At> = {
        layer,
        controller,
        timers: new Set(),
        isWaiting: false,
        hasYielded: false,
        hit: undefined,
      };
      this.#asked.push(candidate);
      try {
        const { signal } = controller;
        const answer = layer.ask({ ...this.#at, type: this.#type, signal });
        if (answer instanceof Promise) {
          this.#wait(candidate, answer);
        } else {
          candidate.hit = answer;
        }
      } catch (error) {
        this.#host.onError(error);
      }
    }
  }

  #wait(candidate: Candidate<At>, answer: Promise<Hit<At> | undefined>): void {
    candidate.isWaiting = true;
    const settle = (hit: Hit<At> | undefined): void => {
      if (candidate.isWaiting) {
        candidate.hit = hit;
        candidate.isWaiting = false;
        this.#stopTimers(candidate);
        this.#decide();
      }
    };
    answer.then(settle, (error: unknown) => {
      // What fails after it was aborted most likely fails because of that.
      if (candidate.isWaiting) {
        this.#host.onError(error);
        settle(undefined);
      }
    });
    const after = (time: number, act: () => void): void => {
      if (time <= MAX_TIME) {
        candidate.timers.add(setTimeout(act, time));
      }
    };
    after(candidate.layer.yieldAfter ?? this.#host.yieldAfter, () => {
      candidate.hasYielded = true;
      this.#decide();
    });
    after(candidate.layer.giveUpAfter ?? this.#host.giveUpAfter, () => {
      this.#drop(candidate);
      this.#decide();
    });
  }

  /** Gives the event to the topmost hit that no layer above holds back, and in the end to the library. */
  #decide(): void {
    while (!this.#isOver) {
      const holding = this.#asked.findIndex(isHolding);
      const index = this.#asked.findIndex(({ hit }) => hit);
      const candidate = this.#asked[index];
      if (candidate?.hit && (holding < 0 || index < holding)) {
        const { hit } = candidate;
        candidate.hit = undefined;
        this.#isTelling = true;
        const goesOn = hit.tell(this.#type, this.#at);
        this.#isTelling = false;
        if (goesOn) {
          this.#ask();
        } else {
          this.#finish(true, index);
        }
      } else if (this.#isDecided) {
        this.#endIfDone();
        return;
      } else if (holding >= 0 || (!this.#isWantedBelow && this.#isWaitingForAny())) {
        return;
      } else {
        this.#finish(false, this.#asked.length);
      }
    }
  }

  /** Whether a layer that has lost its priority could still keep the event. */
  #isWaitingForAny(): boolean {
    return this.#asked.some(({ isWaiting, layer }) => isWaiting && !layer.passesOn);
  }

  /** Decides where the event goes. Only the layers above that let it go on are waited for after that. */
  #finish(isTaken: boolean, index: number): void {
    this.#isDecided = true;
    const above = this.#asked.filter(({ layer }, at) => at < index && layer.passesOn);
    for (const candidate of this.#asked) {
      if (!above.includes(candidate)) {
        this.#drop(candidate);
      }
    }
    this.#asked = above;
    this.#endIfDone();
    this.#host.onDecided(isTaken);
  }

  #endIfDone(): void {
    if (!this.#isOver && !this.#asked.some(({ isWaiting }) => isWaiting)) {
      this.#isOver = true;
      this.#host.onEnd();
    }
  }

  /** Stops waiting for a layer. */
  #drop(candidate: Candidate<At>): void {
    this.#stopTimers(candidate);
    if (candidate.isWaiting) {
      candidate.isWaiting = false;
      candidate.controller.abort();
    }
  }

  #stopTimers({ timers }: Candidate<At>): void {
    for (const timer of timers) {
      clearTimeout(timer);
    }
    timers.clear();
  }
}
