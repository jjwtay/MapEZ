/** Loads a picture where there are images, which can be SVG. */
function loadImage(address: string): Promise<CanvasImageSource> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Without it, nobody can read the canvas any more.
    image.crossOrigin = "anonymous";
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error("The picture cannot be loaded")));
    image.src = address;
  });
}

/** Loads a picture in a web worker. */
const loadBitmap = async (address: string): Promise<CanvasImageSource> =>
  createImageBitmap(await (await fetch(address)).blob());

/** The pictures of symbols. Each one is loaded once. */
export class Pictures {
  /** `undefined` is for one that is not there yet, and `false` for one that cannot be loaded. */
  readonly #pictures = new Map<string, CanvasImageSource | false | undefined>();
  readonly #onLoad: () => void;

  constructor(onLoad: () => void) {
    this.#onLoad = onLoad;
  }

  /** The picture at an address, as far as it is known. */
  get(address: string): CanvasImageSource | false | undefined {
    if (!this.#pictures.has(address)) {
      this.#pictures.set(address, undefined);
      void this.#load(address);
    }
    return this.#pictures.get(address);
  }

  async #load(address: string): Promise<void> {
    const load = typeof Image === "undefined" ? loadBitmap : loadImage;
    this.#pictures.set(address, await load(address).catch(() => false as const));
    this.#onLoad();
  }
}
