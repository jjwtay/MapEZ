interface Registration {
  readonly listener: EventListenerOrEventListenerObject;
  readonly capture: boolean;
}

const isCapture = (options: boolean | EventListenerOptions | undefined): boolean =>
  typeof options === "object" ? options.capture === true : options === true;

/** Knows which events an element has listeners for, which the DOM does not tell. */
export class ListenerRegistry {
  readonly #types = new Map<string, Set<Registration>>();

  /**
   * Records a listener, as `addEventListener` adds it.
   *
   * @returns A function that forgets the listener, or `undefined` when it is
   * not added: it is there already, or its signal is aborted.
   */
  add(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): (() => void) | undefined {
    const signal = typeof options === "object" ? options.signal : undefined;
    const registrations = this.#types.get(type) ?? new Set<Registration>();
    const capture = isCapture(options);
    if (signal?.aborted || find(registrations, listener, capture)) {
      return undefined;
    }
    const registration = { listener, capture };
    this.#types.set(type, registrations.add(registration));
    const forget = (): void => {
      registrations.delete(registration);
    };
    signal?.addEventListener("abort", forget, { once: true });
    return forget;
  }

  /** Forgets a listener, as `removeEventListener` removes it. */
  remove(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void {
    const registrations = this.#types.get(type);
    const registration = registrations && find(registrations, listener, isCapture(options));
    if (registration) {
      registrations.delete(registration);
    }
  }

  /** Whether there is a listener for an event. */
  has(type: string): boolean {
    return (this.#types.get(type)?.size ?? 0) > 0;
  }
}

function find(
  registrations: ReadonlySet<Registration>,
  listener: EventListenerOrEventListenerObject,
  capture: boolean,
): Registration | undefined {
  return [...registrations].find(
    (registration) => registration.listener === listener && registration.capture === capture,
  );
}
