// @vitest-environment jsdom
import type * as Cesium from "cesium";
import {
  type Billboard,
  BillboardCollection,
  Cartesian2,
  Cartographic,
  Color,
  HeightReference,
  HorizontalOrigin,
  Math as CesiumMath,
  VerticalOrigin,
} from "cesium";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { type HitTestContext, type LayerHitEvent, MarkerElement } from "../src/index.js";
import { click, pointer } from "./events.js";
import { type FakeWidget, widgets } from "./fake-widget.js";
import { layerAt, settle, show } from "./helpers.js";

const pins = vi.hoisted(() => new Map<string, HTMLCanvasElement>());

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  /** Without a canvas that can be drawn on, which jsdom does not have. */
  class PinBuilder {
    fromColor(color: Cesium.Color, size: number): HTMLCanvasElement {
      const key = `${color.toCssHexString()} ${size}`;
      const pin = pins.get(key) ?? document.createElement("canvas");
      pins.set(key, pin);
      return pin;
    }
  }
  return { ...(await original<typeof Cesium>()), CesiumWidget, PinBuilder };
});

beforeEach(() => {
  widgets.length = 0;
  pins.clear();
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const BERN = 'latlng="46.948, 7.447"';
const marker = (more = BERN): string => `<cesium-marker ${more}></cesium-marker>`;

function setup(...markers: readonly string[]) {
  const { map, widget } = show(`<cesium-map>${markers.join("")}</cesium-map>`);
  return { map, widget, elements: [...document.querySelectorAll("cesium-marker")] };
}

/** The billboards on a globe. */
function billboardsOf({ scene: { primitives } }: FakeWidget): Billboard[] {
  return Array.from({ length: primitives.length }, (_, index): unknown => primitives.get(index))
    .filter((one) => one instanceof BillboardCollection)
    .flatMap((one) => Array.from({ length: one.length }, (_, index) => one.get(index)));
}

/** The only marker, with its billboard. */
function setupOne(more?: string) {
  const { map, widget, elements } = setup(marker(more));
  const [element] = elements;
  const billboard = element?.cesium;
  if (!element || !billboard) {
    throw new Error("Expected a marker");
  }
  return { map, widget, element, billboard };
}

const placeOf = ({ position }: Billboard): readonly number[] => {
  const { longitude, latitude, height } = Cartographic.fromCartesian(position);
  return [latitude, longitude]
    .map(CesiumMath.toDegrees)
    .concat(height)
    .map((n) => +n.toFixed(5));
};

describe("<cesium-marker>", () => {
  it("is a pin that stands on the ground", () => {
    const { element, widget, billboard } = setupOne();
    expect(element).toBeInstanceOf(MarkerElement);
    expectTypeOf(element.cesium).toEqualTypeOf<Billboard | undefined>();
    expect(billboardsOf(widget)).toEqual([billboard]);
    expect(placeOf(billboard)).toEqual([46.948, 7.447, 0]);
    expect(billboard.heightReference).toBe(HeightReference.CLAMP_TO_GROUND);
    expect(billboard.verticalOrigin).toBe(VerticalOrigin.BOTTOM);
    expect(billboard.horizontalOrigin).toBe(HorizontalOrigin.CENTER);
    expect([billboard.width, billboard.height]).toEqual([48, 48]);
    expect(pins.size).toBe(1);
  });

  it("is at a height if it has one", () => {
    const { element, billboard } = setupOne('latlng="46.948, 7.447, 1200"');
    expect(placeOf(billboard)).toEqual([46.948, 7.447, 1200]);
    expect(billboard.heightReference).toBe(HeightReference.NONE);
    element.latLng = [46, 7];
    expect(placeOf(billboard)).toEqual([46, 7, 0]);
    expect(billboard.heightReference).toBe(HeightReference.CLAMP_TO_GROUND);
    element.latLng = { lat: 45, lng: 6, alt: 10 };
    expect(placeOf(billboard)).toEqual([45, 6, 10]);
    element.latLng = { lat: 45, lng: 6 };
    expect(billboard.heightReference).toBe(HeightReference.CLAMP_TO_GROUND);
    expect(element.cesium).toBe(billboard);
  });

  it("is not there without a place, or with one that is none", () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const { widget, elements } = setup(marker(""), marker('latlng="north"'));
    expect(elements.map(({ cesium }) => cesium)).toEqual([undefined, undefined]);
    expect(widget.scene.primitives).toHaveLength(0);
    expect(warn).toHaveBeenCalledOnce();
    elements[0]?.setAttribute("latlng", "1, 2");
    expect(billboardsOf(widget)).toHaveLength(1);
  });

  it("goes when its place, the element or the map goes", async () => {
    const { widget, elements, map } = setup(marker(), marker(), marker());
    const [a, b, c] = elements;
    expect(billboardsOf(widget)).toEqual([a?.cesium, b?.cesium, c?.cesium]);
    a?.removeAttribute("latlng");
    await settle();
    expect(a?.cesium).toBeUndefined();
    b?.remove();
    expect(billboardsOf(widget)).toEqual([c?.cesium]);
    c?.remove();
    expect(widget.scene.primitives).toHaveLength(0);
    map.append(...(c ? [c] : []));
    expect(billboardsOf(widget)).toEqual([c?.cesium]);
    map.remove();
    expect(c?.cesium).toBeUndefined();
  });

  it("does not mind that the app has removed all from the scene", () => {
    const { widget, elements, map } = setup(marker(), marker());
    widget.scene.primitives.removeAll();
    elements[0]?.remove();
    map.insertAdjacentHTML("beforeend", marker());
    expect(billboardsOf(widget)).toEqual(
      [...map.querySelectorAll("cesium-marker")].slice(-1).map(({ cesium }) => cesium),
    );
  });

  it("has a color, and the same one shares its image", () => {
    const { elements } = setup(
      marker(`${BERN} color="crimson"`),
      marker(`${BERN} color="#dc143c"`),
    );
    const [a, b] = elements;
    const images = (): unknown[] => elements.map(({ cesium }) => cesium?.image);
    expect(new Set(images()).size).toBe(1);
    expect([...pins.keys()]).toEqual(["#dc143c 48"]);
    a?.setAttribute("color", "blue");
    expect(new Set(images()).size).toBe(2);
    b?.removeAttribute("color");
    expect(pins.size).toBe(3);
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    a?.setAttribute("color", "no color");
    expect(warn).toHaveBeenCalledOnce();
    expect(new Set(images()).size).toBe(1);
  });

  it("has a sharp pin on a dense screen", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { billboard } = setupOne('latlng="1, 2" color="red"');
    vi.unstubAllGlobals();
    expect([...pins.keys()]).toEqual(["#ff0000 96"]);
    expect([billboard.width, billboard.height]).toEqual([48, 48]);
  });

  it("can have an image of its own, in a size", () => {
    const setImage = vi.spyOn(Object.getPrototypeOf(setupOne().billboard), "setImage");
    const { element, billboard } = setupOne(`${BERN} image="tower.png"`);
    expect(billboard.image).toBe("tower.png");
    expect([billboard.width, billboard.height]).toEqual([undefined, undefined]);
    element.setAttribute("image-size", "20, 30");
    expect([billboard.width, billboard.height]).toEqual([20, 30]);
    expect(setImage).toHaveBeenCalledOnce();
    const canvas = document.createElement("canvas");
    element.image = canvas;
    expect(setImage).toHaveBeenLastCalledWith(expect.any(String), canvas);
    element.image = undefined;
    expect([billboard.width, billboard.height]).toEqual([20, 30]);
    element.imageSize = undefined;
    expect([billboard.width, billboard.height]).toEqual([48, 48]);
    expect(element.cesium).toBe(billboard);
  });

  it("is at the anchor of its image", () => {
    const { element, billboard } = setupOne(`${BERN} image="a.png" image-anchor="5, 20"`);
    expect(billboard.verticalOrigin).toBe(VerticalOrigin.TOP);
    expect(billboard.horizontalOrigin).toBe(HorizontalOrigin.LEFT);
    expect(billboard.pixelOffset).toEqual(new Cartesian2(-5, -20));
    element.removeAttribute("image-anchor");
    expect(billboard.verticalOrigin).toBe(VerticalOrigin.BOTTOM);
    expect(billboard.horizontalOrigin).toBe(HorizontalOrigin.CENTER);
    expect(billboard.pixelOffset).toEqual(new Cartesian2(0, 0));
  });

  it("can be seen through", () => {
    const { element, billboard } = setupOne(`${BERN} opacity="0.25"`);
    expect(billboard.color).toEqual(Color.WHITE.withAlpha(0.25));
    element.opacity = undefined;
    expect(billboard.color).toEqual(Color.WHITE);
  });

  it("keeps its billboard with all changes, also back to the default", async () => {
    const { element, billboard } = setupOne(
      `${BERN} color="red" image="a.png" image-size="1, 2" image-anchor="3, 4" opacity="0.5"`,
    );
    for (const name of ["color", "image", "image-size", "image-anchor", "opacity"]) {
      element.removeAttribute(name);
    }
    element.latLng = [1, 2];
    await settle();
    expect(element.cesium).toBe(billboard);
    expect([billboard.width, billboard.color.alpha]).toEqual([48, 1]);
  });

  it("says when an option is not what it has to be", () => {
    const error = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { element } = setupOne(`${BERN} image-size="1, 2, 3"`);
    expect(element.imageSize).toBeUndefined();
    expect(error).toHaveBeenCalledOnce();
  });

  it("is its own hit only where CesiumJS has drawn it", () => {
    const { element, billboard } = setupOne();
    const point = new Cartesian2(1, 1);
    const at = (id: unknown) =>
      element.hitTest(point, { pick: () => ({ id }) } as Partial<HitTestContext> as HitTestContext);
    expect(at(element)).toBe(billboard);
    expect(at("another")).toBeUndefined();
  });

  it("has a globe only while it is there, also for a class that extends it", () => {
    class OwnMarker extends MarkerElement {
      get globe(): unknown {
        return this.widget;
      }
    }
    customElements.define("own-marker", OwnMarker);
    const { widget } = show("<cesium-map><own-marker></own-marker></cesium-map>");
    const own = document.querySelector("own-marker") as OwnMarker;
    expect(own.globe).toBeUndefined();
    own.latLng = [1, 2];
    expect(own.globe).toBe(widget);
  });

  it("has the globe drawn again with each change", () => {
    const { element, widget } = setupOne();
    widget.scene.requestRender.mockClear();
    element.opacity = 0.5;
    element.color = "red";
    expect(widget.scene.requestRender).toHaveBeenCalledTimes(2);
  });
});

describe("the events of a <cesium-marker>", () => {
  it("are for the one that CesiumJS has drawn there, before the imagery", () => {
    const log: string[] = [];
    const tile = '<cesium-tile-layer id="t" url="t"></cesium-tile-layer>';
    const { map, widget, elements } = setup(marker(), marker(), tile);
    widget.lookAt(46.8, 8.2);
    const [a, b] = elements;
    const t = layerAt("#t");
    t.hitTest = () => true;
    t.addEventListener("click", () => log.push("tile"));
    map.addEventListener("click", () => log.push("map"));
    a?.addEventListener("click", (event) => {
      expectTypeOf(event).toEqualTypeOf<LayerHitEvent<Billboard>>();
      expect(event.hit).toBe(a.cesium);
      expect(event.latlng?.lat).toBeCloseTo(46.8);
      log.push("a");
    });
    b?.addEventListener("click", () => log.push("b"));
    widget.scene.pick.mockReturnValue({ id: a });
    click(widget.canvas);
    widget.scene.pick.mockReturnValue({ id: b });
    click(widget.canvas);
    widget.scene.pick.mockReturnValue(undefined);
    click(widget.canvas);
    expect(log).toEqual(["a", "b", "tile"]);
  });

  it("have the right id for CesiumJS", () => {
    const { element, billboard } = setupOne();
    expect(billboard.id).toBe(element);
  });

  it("make the pointer a hand over a marker that can be clicked", () => {
    const { element, widget } = setupOne();
    widget.lookAt(46.8, 8.2);
    widget.scene.pick.mockReturnValue({ id: element });
    pointer(widget.canvas, "pointermove");
    expect(widget.scene.pick).not.toHaveBeenCalled();
    element.addEventListener("click", () => {});
    pointer(widget.canvas, "pointermove");
    expect(widget.container.style.cursor).toBe("pointer");
    widget.scene.pick.mockReturnValue(undefined);
    pointer(widget.canvas, "pointermove");
    expect(widget.container.style.cursor).toBe("");
  });
});
