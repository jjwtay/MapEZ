import type { CesiumWidget } from "cesium";
import type { Anchor } from "../protocol.js";
import { pixelOf } from "./pixel-of.js";

/** A popup over a globe, which is what a `<cesium-popup>` has as its `cesium`. */
export interface GlobePopup {
  /** What is over the globe while the popup is open. Its class is `cesium-wc-popup`. */
  readonly element: HTMLElement;
}

/** How a popup looks. */
export interface PopupStyle {
  readonly offset?: readonly [x: number, y: number] | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
  readonly closeButton?: boolean | undefined;
  readonly closeButtonLabel?: string | undefined;
}

/** What a popup needs to know of its element. */
interface PopupOwner {
  /** Where its tip is now. */
  readonly anchor: () => Anchor | undefined;
  /** Whether it closes when another one opens. */
  readonly yields: () => boolean;
  /** Is called when the popup has to close. */
  readonly onClose: () => void;
}

/** How high the tip is, in pixels. */
const TIP = 10;
/** How far the tip is from the corners. */
const CORNER = 16;

const CSS = `
:host {
  position: absolute; top: 0; left: 0; width: max-content; max-width: 100%;
  box-sizing: border-box; padding-bottom: ${TIP}px; pointer-events: auto;
  filter: drop-shadow(0 2px 6px rgb(0 0 0 / 40%));
}
:host(.below) { padding: ${TIP}px 0 0; }
[part="content"] {
  box-sizing: border-box; padding: 12px 30px 12px 14px; overflow: auto;
  overflow-wrap: break-word; border-radius: 8px; color: #333; background: #fff;
}
[part="tip"] {
  position: absolute; bottom: 0; width: ${2 * TIP}px; height: ${TIP}px; margin-left: -${TIP}px;
  background: #fff; clip-path: polygon(0 0, 100% 0, 50% 100%);
}
:host(.below) [part="tip"] {
  top: 0; bottom: auto; clip-path: polygon(50% 0, 100% 100%, 0 100%);
}
[part="close-button"] {
  position: absolute; top: 2px; right: 2px; width: 26px; height: 26px; padding: 0; border: 0;
  border-radius: 6px; color: #666; background: none; font: 20px/26px sans-serif; cursor: pointer;
}
:host(.below) [part="close-button"] { top: ${TIP + 2}px; }
[part="close-button"]:hover { color: #000; }
[part="close-button"][hidden] { display: none; }
`;

let sheet: CSSStyleSheet | undefined;

/** The styles that all popups share. Not as a `<style>`, which a page can forbid. */
function styles(): CSSStyleSheet {
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
  }
  return sheet;
}

/** The least wins where there is no room, such as for a popup that is wider than the map. */
const within = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(value, most));

/** Shows the open popups of a globe over it. */
class PopupPane {
  readonly element = document.createElement("div");
  readonly #boxes = new Set<PopupBox>();
  #stop: (() => void) | undefined;

  constructor() {
    Object.assign(this.element.style, {
      position: "absolute",
      inset: "0",
      overflow: "hidden",
      // All beside the popups belongs to the map.
      pointerEvents: "none",
    });
  }

  add(box: PopupBox, { scene, canvas }: CesiumWidget): void {
    if (this.#boxes.size === 0) {
      canvas.parentElement?.append(this.element);
      this.#stop = scene.postRender.addEventListener(() => this.#place());
    }
    this.#boxes.add(box);
    this.element.append(box.element);
  }

  remove(box: PopupBox): void {
    box.element.remove();
    if (this.#boxes.delete(box) && this.#boxes.size === 0) {
      this.#stop?.();
      this.element.remove();
    }
  }

  /** Closes the popups that do not stay when another one opens. */
  yieldTo(box: PopupBox): void {
    for (const other of this.#boxes) {
      if (other !== box) {
        other.yieldNow();
      }
    }
  }

  #place(): void {
    for (const box of this.#boxes) {
      box.place();
    }
  }
}

const panes = new WeakMap<CesiumWidget, PopupPane>();

/** HTML over a globe, with a tip at a place that it follows while the camera moves. */
export class PopupBox implements GlobePopup {
  readonly element = document.createElement("div");
  readonly #widget: CesiumWidget;
  readonly #owner: PopupOwner;
  readonly #pane: PopupPane;
  readonly #content = document.createElement("div");
  readonly #button = document.createElement("button");
  readonly #tip = document.createElement("div");
  /** The content can get another size at any time, such as with an image. */
  readonly #resizes = new ResizeObserver(() => this.place());
  #offset: PopupStyle["offset"];
  #isOpen = false;

  constructor(widget: CesiumWidget, owner: PopupOwner) {
    this.#widget = widget;
    this.#owner = owner;
    this.#pane = panes.get(widget) ?? new PopupPane();
    panes.set(widget, this.#pane);

    this.element.className = "cesium-wc-popup";
    this.#content.setAttribute("part", "content");
    this.#content.append(document.createElement("slot"));
    this.#tip.setAttribute("part", "tip");
    this.#button.setAttribute("part", "close-button");
    this.#button.type = "button";
    this.#button.textContent = "×";
    this.#button.addEventListener("click", () => owner.onClose());
    const root = this.element.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [styles()];
    root.append(this.#content, this.#tip, this.#button);
  }

  get isOpen(): boolean {
    return this.#isOpen;
  }

  open(): void {
    this.#isOpen = true;
    this.#pane.add(this, this.#widget);
    this.#resizes.observe(this.element);
    this.place();
    this.#pane.yieldTo(this);
  }

  close(): void {
    this.#isOpen = false;
    this.#resizes.disconnect();
    this.#pane.remove(this);
  }

  /** Closes, if its element says so, because another one has opened. */
  yieldNow(): void {
    if (this.#owner.yields()) {
      this.#owner.onClose();
    }
  }

  /** Shows something in the popup. */
  show(content: Node): void {
    this.element.replaceChildren(content);
  }

  style({ offset, maxWidth, maxHeight, closeButton, closeButtonLabel }: PopupStyle): void {
    this.#offset = offset;
    this.#content.style.maxWidth = `${maxWidth ?? 300}px`;
    this.#content.style.maxHeight = maxHeight === undefined ? "" : `${maxHeight}px`;
    this.#button.hidden = closeButton === false;
    this.#button.setAttribute("aria-label", closeButtonLabel ?? "Close popup");
  }

  /** Brings the tip to where the place is now: above it, or below it where there is no room above. */
  place(): void {
    // The app can have destroyed a globe of its own.
    if (this.#widget.isDestroyed()) {
      return;
    }
    const { scene, canvas } = this.#widget;
    const { style, classList, offsetWidth: width, offsetHeight: height } = this.element;
    const anchor = this.#owner.anchor();
    const pixel = anchor && pixelOf(scene, anchor.place);
    style.visibility = pixel ? "" : "hidden";
    if (!anchor || !pixel) {
      return;
    }
    const [x, y] = [pixel.x + (this.#offset?.[0] ?? 0), pixel.y + (this.#offset?.[1] ?? 0)];
    const isInside = x >= 0 && x <= canvas.clientWidth;
    const middle = x - width / 2;
    const left = isInside ? within(middle, 0, canvas.clientWidth - width) : middle;
    const above = y - anchor.lift - height;
    const isBelow = above < 0 && y >= 0 && y + height <= canvas.clientHeight;
    classList.toggle("below", isBelow);
    // On whole pixels, so that text is sharp.
    style.transform = `translate(${Math.round(left)}px, ${Math.round(isBelow ? y : above)}px)`;
    this.#tip.style.left = `${Math.round(within(x - left, CORNER, width - CORNER))}px`;
  }
}
