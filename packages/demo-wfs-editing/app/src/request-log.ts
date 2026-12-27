/** Shows what the page asked the worker for, and how long that took. */
const LENGTH = 14;

export class RequestLog {
  readonly #list: HTMLElement;

  constructor(list: HTMLElement) {
    this.#list = list;
  }

  add(protocol: "WMS" | "WFS", text: string): void {
    const line = document.createElement("li");
    const name = document.createElement("b");
    name.textContent = protocol;
    name.className = protocol.toLowerCase();
    line.append(name, ` ${text}`);
    this.#list.prepend(line);
    this.#list.children[LENGTH]?.remove();
  }

  /** Waits for an answer, and shows how long it took. */
  async time<T>(protocol: "WMS" | "WFS", text: string, answer: Promise<T>): Promise<T> {
    const start = performance.now();
    const result = await answer;
    this.add(protocol, `${text}, ${Math.round(performance.now() - start)} ms`);
    return result;
  }

  /** Gives what counts the tiles of a layer. It adds a line when there are no more to wait for. */
  tiles(layers: string): (answer: Promise<unknown>) => void {
    let count = 0;
    let pending = 0;
    let since = 0;
    const end = (): void => {
      pending -= 1;
      if (pending === 0) {
        const duration = Math.round(performance.now() - since);
        this.add(
          "WMS",
          `getMap: ${count} ${count === 1 ? "tile" : "tiles"} of ${layers}, ${duration} ms`,
        );
      }
    };
    return (answer) => {
      if (pending === 0) {
        count = 0;
        since = performance.now();
      }
      count += 1;
      pending += 1;
      answer.then(end, end);
    };
  }
}
