// @vitest-environment jsdom
import type * as Cesium from "cesium";
import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  type CesiumWidget,
  Math as CesiumMath,
  SceneMode,
} from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { MapElement, type MarkerElement, PopupElement } from "../src/index.js";
import { click, drag } from "./events.js";
import { FakeWidget, widgets } from "./fake-widget.js";
import { layerAt, settle, show } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  class PinBuilder {
    fromColor = (): HTMLCanvasElement => document.createElement("canvas");
  }
  return { ...(await original<typeof Cesium>()), CesiumWidget, PinBuilder };
});

/** How large all popups are. */
const size = { width: 100, height: 50 };
let log: string[] = [];

/** Tells of a new size when a test says so. */
class FakeResizeObserver {
  static readonly all = new Set<FakeResizeObserver>();
  constructor(readonly tell: () => void) {}
  observe(): void {
    FakeResizeObserver.all.add(this);
  }
  disconnect(): void {
    FakeResizeObserver.all.delete(this);
  }
}

beforeEach(() => {
  widgets.length = 0;
  log = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  Object.assign(size, { width: 100, height: 50 });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => size.height);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  FakeResizeObserver.all.clear();
});

const BERN = 'latlng="46.948, 7.447"';
const TILES = '<cesium-tile-layer id="t" url="t"></cesium-tile-layer>';
const popup = (more = "", content = "<b>Hello</b>"): string =>
  `<cesium-popup ${more}>${content}</cesium-popup>`;
const marker = (...popups: readonly string[]): string =>
  `<cesium-marker ${BERN}>${popups.join("")}</cesium-marker>`;

/** Lets all places of a globe be at a pixel of its canvas, and sees them from above. */
function see(widget: FakeWidget, x = 400, y = 300): void {
  widget.lookAt(46.8, 8.2);
  widget.scene.cartesianToCanvasCoordinates.mockReturnValue(new Cartesian2(x, y));
}

function setup(...children: readonly string[]) {
  const { map, widget } = show(`<cesium-map>${children.join("")}</cesium-map>`);
  see(widget);
  widget.render();
  const popups = [...document.querySelectorAll("cesium-popup")];
  const markers = [...document.querySelectorAll("cesium-marker")];
  return { map, widget, popups, markers };
}

/** What is shown over a globe. */
const boxesOn = (widget: FakeWidget): HTMLElement[] => [
  ...widget.element.querySelectorAll<HTMLElement>(".cesium-wc-popup"),
];
const textsOn = (widget: FakeWidget): (string | null)[] =>
  boxesOn(widget).map(({ textContent }) => textContent);
const partOf = (box: HTMLElement | undefined, part: string): HTMLElement | null | undefined =>
  box?.shadowRoot?.querySelector<HTMLElement>(`[part~="${part}"]`);

/** Clicks on a marker, which CesiumJS finds there. */
function clickOn(widget: FakeWidget, element: MarkerElement | undefined): void {
  widget.scene.pick.mockReturnValue(element && { id: element });
  click(widget.canvas);
  widget.scene.pick.mockReturnValue(undefined);
}

const first = <T>([one]: readonly T[]): T => {
  if (one === undefined) {
    throw new Error("Expected one");
  }
  return one;
};

describe("a <cesium-popup> in a map", () => {
  it("is shown over the globe at its place, while it is open", () => {
    const { widget, popups } = setup(popup(`${BERN} open`), popup(BERN), popup("open"));
    expect(textsOn(widget)).toEqual(["Hello"]);
    const [element, closed, nowhere] = popups;
    expect(element).toBeInstanceOf(PopupElement);
    expectTypeOf(first(popups).open).toEqualTypeOf<boolean | undefined>();
    expect(element?.cesium?.element).toBe(boxesOn(widget)[0]);
    expect(nowhere?.cesium).toBeUndefined();
    first(popups).open = false;
    expect(element?.hasAttribute("open")).toBe(false);
    expect(boxesOn(widget)).toEqual([]);
    closed?.setAttribute("open", "");
    expect(textsOn(widget)).toEqual(["Hello"]);
  });

  it("is at its place on the ground, or at its height", () => {
    const { widget, popups } = setup(popup(`${BERN} open auto-close="false"`));
    const { scene } = widget;
    const asked = () => {
      scene.cartesianToCanvasCoordinates.mockClear();
      widget.render();
      const { height, latitude } = Cartographic.fromCartesian(
        first(first(scene.cartesianToCanvasCoordinates.mock.calls)),
      );
      return [CesiumMath.toDegrees(latitude), height].map((n) => +n.toFixed(3));
    };
    expect(asked()).toEqual([46.948, 0]);
    scene.globe?.getHeight.mockReturnValue(540);
    expect(asked()).toEqual([46.948, 540]);
    first(popups).latLng = [46, 7, 1000];
    expect(asked()).toEqual([46, 1000]);
    scene.globe = undefined;
    first(popups).latLng = { lat: 45, lng: 7 };
    expect(asked()).toEqual([45, 0]);
  });

  it("has its tip at the place, and follows it", () => {
    const { widget, popups } = setup(popup(`${BERN} open`));
    const box = first(boxesOn(widget));
    expect(box.style.transform).toBe("translate(350px, 250px)");
    see(widget, 500, 200);
    widget.render();
    expect(box.style.transform).toBe("translate(450px, 150px)");
    first(popups).offset = [10, -5];
    expect(box.style.transform).toBe("translate(460px, 145px)");
  });

  it("stays at its place when its content gets another size", () => {
    const { widget } = setup(popup(`${BERN} open`));
    size.height = 90;
    for (const { tell } of FakeResizeObserver.all) tell();
    expect(first(boxesOn(widget)).style.transform).toBe("translate(350px, 210px)");
  });

  it("leaves nothing on the globe when it is closed", () => {
    const stays = popup(`${BERN} auto-close="false"`);
    const { widget, popups } = setup(stays, stays);
    const { postRender } = widget.scene;
    const inside = [...widget.element.children];
    const listeners = postRender.numberOfListeners;
    for (const one of popups) one.open = true;
    expect(boxesOn(widget)).toHaveLength(2);
    const added = [...widget.element.children].filter((one) => !inside.includes(one));
    const styles = boxesOn(widget).map(({ shadowRoot }) => shadowRoot?.adoptedStyleSheets[0]);
    expect(styles[0]).toBeInstanceOf(CSSStyleSheet);
    expect(styles[1]).toBe(styles[0]);
    // All beside the popups belongs to the globe.
    expect(added.map((one) => getComputedStyle(one).pointerEvents)).toEqual(["none"]);
    expect(FakeResizeObserver.all.size).toBe(2);
    for (const one of popups) one.open = false;
    expect([...widget.element.children]).toEqual(inside);
    expect(postRender.numberOfListeners).toBe(listeners);
    expect(FakeResizeObserver.all.size).toBe(0);
  });

  it("does nothing on a globe that its app has destroyed", () => {
    const { widget, popups } = setup(popup(`${BERN} open`));
    widget.destroy();
    expect(() => {
      first(popups).offset = [1, 1];
    }).not.toThrow();
  });

  it("is hidden beyond the horizon, behind the camera and while the scene changes its form", () => {
    const { widget } = setup(popup(`${BERN} open`));
    const box = first(boxesOn(widget));
    const isSeen = () => {
      widget.render();
      return box.style.visibility !== "hidden";
    };
    expect(isSeen()).toBe(true);
    widget.lookAt(-46, -172);
    expect(isSeen()).toBe(false);
    widget.scene.mode = SceneMode.COLUMBUS_VIEW;
    expect(isSeen()).toBe(true);
    widget.scene.mode = SceneMode.MORPHING;
    expect(isSeen()).toBe(false);
    widget.scene.mode = SceneMode.SCENE3D;
    see(widget);
    expect(isSeen()).toBe(true);
    widget.scene.cartesianToCanvasCoordinates.mockReturnValue(undefined);
    expect(isSeen()).toBe(false);
  });

  it("is seen where the ground and the camera are below the sea", () => {
    const { widget } = setup(popup('latlng="31.5, 35.5" open'));
    widget.scene.globe?.getHeight.mockReturnValue(-430);
    widget.lookAt(31.5, 35.5, 100);
    widget.render();
    expect(first(boxesOn(widget)).style.visibility).not.toBe("hidden");
    widget.lookAt(31.5, 35.5, -200);
    widget.render();
    expect(first(boxesOn(widget)).style.visibility).not.toBe("hidden");
  });

  it("stays in the map where it can", () => {
    const { widget } = setup(popup(`${BERN} open`));
    const box = first(boxesOn(widget));
    const at = (x: number, y: number) => {
      see(widget, x, y);
      widget.render();
      return [box.style.transform, partOf(box, "tip")?.style.left, box.classList.contains("below")];
    };
    expect(at(400, 300)).toEqual(["translate(350px, 250px)", "50px", false]);
    expect(at(20, 300)).toEqual(["translate(0px, 250px)", "20px", false]);
    expect(at(790, 300)).toEqual(["translate(700px, 250px)", "84px", false]);
    expect(at(400, 30)).toEqual(["translate(350px, 30px)", "50px", true]);
    // Its place is not in the map either.
    expect(at(-40, 300)).toEqual(["translate(-90px, 250px)", "50px", false]);
    expect(at(400, -30)).toEqual(["translate(350px, -80px)", "50px", false]);
    size.width = 900;
    expect(at(400, 300)).toEqual(["translate(0px, 250px)", "400px", false]);
    size.width = 100;
    // There is no room below, so that would not help.
    size.height = 580;
    expect(at(400, 30)).toEqual(["translate(350px, -550px)", "50px", false]);
  });

  it("has a size that its content can scroll in", () => {
    const { widget, popups } = setup(popup(`${BERN} open max-width="200"`));
    const { style } = partOf(boxesOn(widget)[0], "content") ?? {};
    expect([style?.maxWidth, style?.maxHeight]).toEqual(["200px", ""]);
    first(popups).maxHeight = 90;
    first(popups).maxWidth = undefined;
    expect([style?.maxWidth, style?.maxHeight]).toEqual(["300px", "90px"]);
  });
});

describe("a <cesium-popup> in a marker", () => {
  it("opens with a click on the marker, and closes with the next one", () => {
    const { widget, map, markers, popups } = setup(marker(popup()));
    for (const type of ["popupopen", "popupclose"] as const) {
      for (const one of [map, first(markers), first(popups)]) {
        one.addEventListener(type, ({ target }) => {
          expect(target).toBe(popups[0]);
          log.push(`${one.localName} ${type}`);
        });
      }
    }
    expect(boxesOn(widget)).toEqual([]);
    clickOn(widget, markers[0]);
    expect(textsOn(widget)).toEqual(["Hello"]);
    expect(popups[0]?.hasAttribute("open")).toBe(true);
    expect(log).toEqual([
      "cesium-popup popupopen",
      "cesium-marker popupopen",
      "cesium-map popupopen",
    ]);
    clickOn(widget, markers[0]);
    expect(boxesOn(widget)).toEqual([]);
    expect(popups[0]?.open).toBeUndefined();
    expect(log.slice(3)).toEqual([
      "cesium-popup popupclose",
      "cesium-marker popupclose",
      "cesium-map popupclose",
    ]);
  });

  it("is above the image of the marker, and goes with it", () => {
    const { widget, markers } = setup(marker(popup("open")));
    const box = first(boxesOn(widget));
    expect(box.style.transform).toBe("translate(350px, 202px)");
    first(markers).imageAnchor = [10, 20];
    widget.render();
    expect(box.style.transform).toBe("translate(350px, 230px)");
    widget.scene.cartesianToCanvasCoordinates.mockClear();
    first(markers).latLng = [46, 7, 3];
    widget.render();
    const [place] = first(widget.scene.cartesianToCanvasCoordinates.mock.calls);
    expect(Cartographic.fromCartesian(place).height).toBeCloseTo(3);
  });

  it("can be at a place of its own", () => {
    const { widget, markers } = setup(marker(popup('latlng="46, 7, 30"')));
    clickOn(widget, markers[0]);
    const [place] = first(widget.scene.cartesianToCanvasCoordinates.mock.calls.slice(-1));
    expect(Cartographic.fromCartesian(place).height).toBeCloseTo(30);
    expect(first(boxesOn(widget)).style.transform).toBe("translate(350px, 250px)");
  });

  it("waits for the marker, and closes without it", async () => {
    const { widget, markers, popups } = setup(`<cesium-marker>${popup("open")}</cesium-marker>`);
    expect(boxesOn(widget)).toEqual([]);
    expect(first(popups).textContent).toBe("Hello");
    first(markers).latLng = [1, 2];
    expect(textsOn(widget)).toEqual(["Hello"]);
    first(markers).latLng = undefined;
    await settle();
    expect(boxesOn(widget)).toEqual([]);
    expect(first(popups).innerHTML).toBe("<b>Hello</b>");
  });

  it("goes with a move to another marker or another globe", async () => {
    const { widget, map, markers, popups } = setup(marker(popup()), marker());
    first(markers.slice(1)).append(first(popups));
    await settle();
    clickOn(widget, markers[0]);
    expect(boxesOn(widget)).toEqual([]);
    clickOn(widget, markers[1]);
    expect(textsOn(widget)).toEqual(["Hello"]);
    const other = new FakeWidget(document.body.appendChild(document.createElement("div")));
    see(other);
    map.viewer = other as unknown as CesiumWidget;
    await settle();
    expect([textsOn(widget), textsOn(other)]).toEqual([[], ["Hello"]]);
  });

  it("lets the marker be without events when it is gone", () => {
    const { widget, markers, popups, map } = setup(marker(popup()));
    map.addEventListener("click", () => log.push("map"));
    clickOn(widget, markers[0]);
    expect(log).toEqual([]);
    first(popups).remove();
    expect(boxesOn(widget)).toEqual([]);
    clickOn(widget, markers[0]);
    expect(log).toEqual(["map"]);
  });
});

describe("a <cesium-popup> in a layer", () => {
  const PLACES = ["Bern", "<i>Thun</i>"];

  function setupLayer(more = "") {
    const all = setup(TILES.replace("></", `>${popup(more)}</`));
    const layer = layerAt("#t");
    layer.hitTest = ({ x }) => (x < 400 ? PLACES[0] : x < 600 ? PLACES[1] : undefined);
    return { ...all, layer, element: first(all.popups) };
  }

  it("opens where the layer was clicked, and moves to the next place", async () => {
    const { widget } = setupLayer();
    const places = () =>
      Cartographic.fromCartesian(
        first(first(widget.scene.cartesianToCanvasCoordinates.mock.calls.slice(-1))),
      ).longitude;
    click(widget.canvas, { clientX: 300 });
    const box = first(boxesOn(widget));
    const before = places();
    click(widget.canvas, { clientX: 500 });
    expect(places()).toBeGreaterThan(before);
    expect(boxesOn(widget)).toEqual([box]);
    await settle();
    click(widget.canvas, { clientX: 700 });
    expect(boxesOn(widget)).toEqual([]);
  });

  it("is on the ground there, also when that is loaded later", () => {
    const { widget } = setupLayer();
    const place = Cartesian3.fromDegrees(8, 47, 900);
    widget.scene.globe?.pick.mockReturnValue(place);
    click(widget.canvas, { clientX: 300 });
    widget.scene.globe?.getHeight.mockReturnValue(1200);
    widget.render();
    const [at] = first(widget.scene.cartesianToCanvasCoordinates.mock.calls.slice(-1));
    expect(Cartographic.fromCartesian(at).height).toBeCloseTo(1200);
  });

  it("closes with the next click if it has a place of its own", () => {
    const { widget } = setupLayer(BERN);
    click(widget.canvas, { clientX: 300 });
    expect(textsOn(widget)).toEqual(["Hello"]);
    click(widget.canvas, { clientX: 500 });
    expect(boxesOn(widget)).toEqual([]);
  });

  it("does not open with a click that is not from the globe", () => {
    const { widget, layer, element } = setupLayer(BERN);
    layer.click();
    expect(boxesOn(widget)).toEqual([]);
    expect(element.open).toBeUndefined();
  });

  it("has the content for what was hit, where a string is text", () => {
    const { widget, element, layer } = setupLayer();
    element.contentOf = (hit) => `${hit}!`;
    click(widget.canvas, { clientX: 300 });
    expect(textsOn(widget)).toEqual(["Bern!"]);
    click(widget.canvas, { clientX: 500 });
    expect(textsOn(widget)).toEqual(["<i>Thun</i>!"]);
    const node = document.createElement("p");
    element.contentOf = () => node;
    click(widget.canvas, { clientX: 300 });
    expect(first(boxesOn(widget)).contains(node)).toBe(true);
    element.contentOf = undefined;
    expect(textsOn(widget)).toEqual(["Hello"]);
    expect(layer.cesium).toBeDefined();
  });

  it("does not open without content for it", () => {
    const { widget, element } = setupLayer();
    element.contentOf = (hit) => (hit === "Bern" ? null : "Thun");
    click(widget.canvas, { clientX: 500 });
    expect(textsOn(widget)).toEqual(["Thun"]);
    click(widget.canvas, { clientX: 300 });
    expect(boxesOn(widget)).toEqual([]);
    expect(element.open).toBeUndefined();
  });

  it("needs a place to open without a click", () => {
    const { widget, element } = setupLayer("open");
    expect(boxesOn(widget)).toEqual([]);
    element.latLng = [1, 2];
    expect(textsOn(widget)).toEqual(["Hello"]);
  });

  it("stays open when the layer is replaced", async () => {
    const { widget, layer, element } = setupLayer();
    click(widget.canvas, { clientX: 300 });
    for (const type of ["popupopen", "popupclose"]) {
      element.addEventListener(type, () => log.push(type));
    }
    const before = layer.cesium;
    layer.url = "other";
    await settle();
    expect(layer.cesium).not.toBe(before);
    expect(textsOn(widget)).toEqual(["Hello"]);
    expect(log).toEqual([]);
  });
});

/** Presses a key somewhere on the page. */
const press = (key: string): boolean =>
  document.body.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
const use = (event: Event) => event.preventDefault();

describe("closing a <cesium-popup>", () => {
  it("is done by opening another one, unless it says not to", () => {
    const { widget, popups, markers } = setup(
      popup(`${BERN} open auto-close="false"`, "a"),
      popup(`${BERN} open`, "b"),
      marker(popup("", "c")),
    );
    expect(textsOn(widget)).toEqual(["a", "b"]);
    clickOn(widget, markers[0]);
    expect(textsOn(widget)).toEqual(["a", "c"]);
    expect(popups.map(({ open }) => open)).toEqual([true, undefined, true]);
  });

  it("is done by a click on the map, unless it says not to, and not by a drag", () => {
    const { widget, popups } = setup(
      popup(`${BERN} open auto-close="false" close-on-click="false"`, "a"),
      popup(`${BERN} open`, "b"),
    );
    drag(widget.canvas, 30);
    click(widget.canvas, { clientX: 430 });
    expect(textsOn(widget)).toEqual(["a", "b"]);
    click(first(boxesOn(widget)));
    expect(textsOn(widget)).toEqual(["a", "b"]);
    drag(widget.canvas, 0);
    click(widget.canvas);
    expect(textsOn(widget)).toEqual(["a"]);
    first(popups).closeOnClick = undefined;
    click(widget.canvas);
    expect(textsOn(widget)).toEqual([]);
  });

  it("is not done by the click that opens it, when the map gets that too", async () => {
    const { widget, markers, map } = setup(marker(popup()));
    map.addEventListener("click", () => log.push("map"));
    first(markers).bubblingPointerEvents = true;
    clickOn(widget, markers[0]);
    expect(log).toEqual(["map"]);
    expect(textsOn(widget)).toEqual(["Hello"]);
    await settle();
    click(widget.canvas);
    expect(textsOn(widget)).toEqual([]);
  });

  it("is done by Escape, unless it says not to or something else has used it", () => {
    const { widget } = setup(
      popup(`${BERN} open auto-close="false" close-on-escape-key="false"`, "a"),
      popup(`${BERN} open`, "b"),
    );
    press("Enter");
    document.body.addEventListener("keydown", use);
    press("Escape");
    document.body.removeEventListener("keydown", use);
    expect(textsOn(widget)).toEqual(["a", "b"]);
    press("Escape");
    expect(textsOn(widget)).toEqual(["a"]);
  });

  it("is done by its button, which can have another label or be away", () => {
    const { widget, popups } = setup(popup(`${BERN} open close-button-label="Zu"`));
    const button = partOf(boxesOn(widget)[0], "close-button");
    expect(button?.getAttribute("aria-label")).toBe("Zu");
    first(popups).closeButtonLabel = undefined;
    expect(button?.getAttribute("aria-label")).toBe("Close popup");
    first(popups).closeButton = false;
    expect(button?.hidden).toBe(true);
    first(popups).closeButton = undefined;
    expect(button?.hidden).toBe(false);
    button?.click();
    expect(boxesOn(widget)).toEqual([]);
    expect(popups[0]?.hasAttribute("open")).toBe(false);
  });
});

describe("the content of a <cesium-popup>", () => {
  it("can change while it is open", async () => {
    const { widget, popups } = setup(popup(`${BERN} open`));
    const element = first(popups);
    element.append(" you");
    await settle();
    expect(textsOn(widget)).toEqual(["Hello you"]);
    element.innerHTML = "<i>New</i>";
    expect(first(boxesOn(widget)).querySelector("i")?.textContent).toBe("New");
  });

  it("stays the same popup with all changes, also back to the default", async () => {
    const { popups, widget } = setup(
      popup(`${BERN} open offset="1, 2" max-width="9" max-height="9" auto-close="false"`),
    );
    const element = first(popups);
    const box = element.cesium;
    for (const type of ["popupopen", "popupclose"]) {
      element.addEventListener(type, () => log.push(type));
    }
    for (const name of ["offset", "max-width", "max-height", "auto-close"]) {
      element.removeAttribute(name);
    }
    element.latLng = [46, 7];
    await settle();
    expect(element.cesium).toBe(box);
    expect(textsOn(widget)).toEqual(["Hello"]);
    expect(log).toEqual([]);
  });

  it("comes back when the map goes, and is shown again with it", () => {
    const { map, popups } = setup(popup(`${BERN} open`));
    map.remove();
    expect(first(popups).innerHTML).toBe("<b>Hello</b>");
    expect(first(popups).open).toBe(true);
    document.body.append(map);
    const again = first(widgets.slice(-1));
    expect(textsOn(again)).toEqual(["Hello"]);
  });
});

describe("a <cesium-popup> that is taken off the page", () => {
  it("stays as it is, whatever happens on the map", () => {
    const { widget, popups } = setup(popup(`${BERN} open`));
    first(popups).remove();
    click(widget.canvas);
    press("Escape");
    expect(first(popups).open).toBe(true);
  });

  it("tells that it is open again if it was closed in between", () => {
    const { map, popups } = setup(popup(`${BERN} open`));
    const element = first(popups);
    for (const type of ["popupopen", "popupclose"]) {
      element.addEventListener(type, () => log.push(type));
    }
    element.remove();
    map.append(element);
    expect(log).toEqual([]);
    element.remove();
    element.open = false;
    map.append(element);
    element.open = true;
    expect(log).toEqual(["popupopen"]);
  });

  it("is not told as ready when that happens while it opens", () => {
    const { popups } = setup(popup(BERN));
    const element = first(popups);
    const parent = element.parentElement;
    element.remove();
    element.open = true;
    element.addEventListener("popupopen", () => element.remove());
    element.addEventListener("cesium-ready", () => log.push("ready"));
    parent?.append(element);
    expect(element.cesium).toBeUndefined();
    expect(log).toEqual([]);
  });
});

describe("a <cesium-popup> over a globe of the app", () => {
  it("is where the globe is, and closes with a click there", () => {
    const place = document.createElement("div");
    document.body.append(place);
    const widget = new FakeWidget(place);
    see(widget);
    const map = new MapElement();
    map.viewer = widget as unknown as CesiumWidget;
    map.innerHTML = popup(`${BERN} open`);
    document.body.append(map);
    expect(textsOn(widget)).toEqual(["Hello"]);
    click(widget.canvas);
    expect(textsOn(widget)).toEqual([]);
  });
});
