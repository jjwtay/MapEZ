/** Shows what the page asked the worker for, and how long that took. */
const LENGTH = 14;

export class RequestLog {
  readonly #list: HTMLElement;
  /** The images that are being drawn, which are shown as one line. */
  #images = 0;
  #pending = 0;
  #since = 0;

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

  /** Counts an image, and shows a line when there are no more to wait for. */
  image(answer: Promise<unknown>): void {
    if (this.#pending === 0) {
      this.#images = 0;
      this.#since = performance.now();
    }
    this.#images += 1;
    this.#pending += 1;
    const end = (): void => {
      this.#pending -= 1;
      if (this.#pending === 0) {
        const duration = Math.round(performance.now() - this.#since);
        this.add(
          "WMS",
          `getMap: ${this.#images} ${this.#images === 1 ? "tile" : "tiles"}, ${duration} ms`,
        );
      }
    };
    answer.then(end, end);
  }
}
