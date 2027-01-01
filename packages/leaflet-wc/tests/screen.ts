import { afterEach, beforeEach, vi } from "vitest";

type Picture = HTMLImageElement | HTMLCanvasElement;

/** What is on the screen, for jsdom, which has neither places nor pixels. */
export const screen = {
  /** Whether a picture has something at one of its pixels. */
  ink: (_picture: Picture, _x: number, _y: number): boolean => false,
  /** What was copied to read it. */
  copied: [] as Picture[],
  /** The options of each context, with its canvas. */
  contexts: [] as { readonly canvas: HTMLCanvasElement; readonly options: unknown }[],
};

const loaded = new WeakSet<Element>();

/** Loads an image, or fails to. */
export function finish(image: Element, type: "load" | "error" = "load"): void {
  if (type === "load") loaded.add(image);
  image.dispatchEvent(new Event(type));
}

const SHIFT = /translate(?:3d)?\((-?[\d.]+)px, (-?[\d.]+)px/;

/** Where an element is, by the transforms of Leaflet. */
function rectOf(element: Element): DOMRect {
  let [x, y] = [0, 0];
  for (let one: Element | null = element; one instanceof HTMLElement; one = one.parentElement) {
    const [, dx = 0, dy = 0] = SHIFT.exec(one.style.transform) ?? [];
    x += Number(dx);
    y += Number(dy);
  }
  const { width, height } = element instanceof HTMLElement ? element.style : {};
  return DOMRect.fromRect({
    x,
    y,
    width: Number.parseFloat(width ?? "") || 0,
    height: Number.parseFloat(height ?? "") || 0,
  });
}

const sizeOf = (picture: Picture): readonly [number, number] =>
  picture instanceof HTMLImageElement
    ? [picture.naturalWidth, picture.naturalHeight]
    : [picture.width, picture.height];

/** As the browser: an image of another origin that did not ask for it makes a canvas unreadable. */
const isForeign = (picture: Picture): boolean =>
  picture instanceof HTMLImageElement &&
  picture.crossOrigin === null &&
  new URL(picture.src).origin !== location.origin;

function contextOf(canvas: HTMLCanvasElement) {
  const inked = new Set<string>();
  let isUnreadable = false;
  return {
    canvas,
    save() {},
    restore() {},
    setTransform() {},
    transferFromImageBitmap() {},
    clearRect: () => inked.clear(),
    drawImage(picture: Picture | object, x: number, y: number, width: number, height: number) {
      if (!(picture instanceof HTMLImageElement || picture instanceof HTMLCanvasElement)) return;
      const [across, down] = sizeOf(picture);
      screen.copied.push(picture);
      if (across === 0) throw new DOMException("It is broken", "InvalidStateError");
      isUnreadable ||= isForeign(picture);
      for (let j = 0; j < canvas.height; j += 1) {
        for (let i = 0; i < canvas.width; i += 1) {
          const [u, v] = [(i + 0.5 - x) / width, (j + 0.5 - y) / height];
          if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
          if (screen.ink(picture, Math.floor(u * across), Math.floor(v * down))) {
            inked.add(`${i},${j}`);
          }
        }
      }
    },
    getImageData(left: number, top: number, width: number, height: number) {
      if (isUnreadable) throw new DOMException("It is tainted", "SecurityError");
      const data = new Uint8ClampedArray(width * height * 4);
      for (const one of inked) {
        const [i = 0, j = 0] = one.split(",").map(Number);
        data[((j - top) * width + i - left) * 4 + 3] = 255;
      }
      return { data, width, height };
    },
  };
}

/** Has a screen in each test of a file. */
export function useScreen(): void {
  beforeEach(() => {
    screen.ink = () => false;
    screen.contexts.length = 0;
    screen.copied.length = 0;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect(
      this: Element,
    ) {
      return rectOf(this);
    });
    for (const name of ["naturalWidth", "naturalHeight"] as const) {
      vi.spyOn(HTMLImageElement.prototype, name, "get").mockImplementation(function size(
        this: HTMLImageElement,
      ) {
        return loaded.has(this) ? 256 : 0;
      });
    }
    const contexts = new WeakMap<HTMLCanvasElement, ReturnType<typeof contextOf>>();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function context(
      this: HTMLCanvasElement,
      _type: string,
      options?: unknown,
    ) {
      const existing = contexts.get(this) ?? contextOf(this);
      if (!contexts.has(this)) screen.contexts.push({ canvas: this, options });
      contexts.set(this, existing);
      return existing as never;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
}
