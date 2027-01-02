// @vitest-environment jsdom
import {
  type AttributionControl,
  type Control,
  type FullscreenControl,
  type LeafletMap,
  ScaleControl,
  type ZoomControl,
} from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  AttributionControlElement,
  ControlElement,
  CustomControlElement,
  FullscreenControlElement,
  LayerElement,
  type MapElement,
  MapElement as MapElementClass,
  ScaleControlElement,
  ZoomControlElement,
} from "../src/index.js";
import { leafletOf, mount, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** A map with the given children. */
function inMap(html: string, attributes = `center="0, 0" zoom="2"`) {
  const root = mount(`<leaflet-map ${attributes}>${html}</leaflet-map>`);
  const element: MapElement = query(root, "leaflet-map", MapElementClass);
  return { root, element, map: leafletOf(element) };
}

const containerOf = (control: Control): HTMLElement => {
  const container = control.getContainer();
  if (!container) throw new Error("Expected the control to be on a map");
  return container;
};

const count = (map: LeafletMap, selector: string): number =>
  map.getContainer().querySelectorAll(selector).length;

/** What is in a corner of the map, from top to bottom: an id in it, or the class of a control of Leaflet. */
const corner = (map: LeafletMap, name: string): readonly string[] =>
  [...map.getContainer().querySelectorAll(`.leaflet-${name.replace(" ", ".leaflet-")} > *`)].map(
    (one) =>
      one.querySelector("[id]")?.id ??
      /leaflet-control-(\w+)/.exec(one.className)?.[1] ??
      one.className,
  );

describe("the elements for controls", () => {
  it.each([
    ["leaflet-control", CustomControlElement],
    ["leaflet-scale-control", ScaleControlElement],
    ["leaflet-zoom-control", ZoomControlElement],
    ["leaflet-attribution-control", AttributionControlElement],
    ["leaflet-fullscreen-control", FullscreenControlElement],
  ])("<%s> is a control, and no layer", (tag, type) => {
    expect(type.elementName).toBe(tag);
    expect(customElements.get(tag)).toBe(type);
    const element = document.createElement(tag);
    expect(element).toBeInstanceOf(ControlElement);
    expect(element).not.toBeInstanceOf(LayerElement);
  });

  it("have the types of Leaflet", () => {
    expectTypeOf<ZoomControlElement>().toExtend<ControlElement>();
    expectTypeOf<AttributionControlElement>().toExtend<ControlElement>();
    expectTypeOf<CustomControlElement["leaflet"]>().toEqualTypeOf<Control | undefined>();
    expectTypeOf<ScaleControlElement["leaflet"]>().toEqualTypeOf<ScaleControl | undefined>();
    expectTypeOf<ZoomControlElement["leaflet"]>().toEqualTypeOf<ZoomControl | undefined>();
    expectTypeOf<AttributionControlElement["leaflet"]>().toEqualTypeOf<
      AttributionControl | undefined
    >();
    expectTypeOf<FullscreenControlElement["leaflet"]>().toEqualTypeOf<
      FullscreenControl | undefined
    >();
    expectTypeOf<ControlElement["position"]>().toEqualTypeOf<
      "topleft" | "topright" | "bottomleft" | "bottomright" | undefined
    >();
    expectTypeOf<AttributionControlElement["leafletPrefix"]>().toEqualTypeOf<
      string | false | undefined
    >();
  });

  it("pass their options to Leaflet", () => {
    const { root } = inMap(`
      <leaflet-scale-control position="topright" max-width="200" metric="false" imperial="true"
        update-when-idle></leaflet-scale-control>
      <leaflet-zoom-control zoom-in-text="in" zoom-in-title="In" zoom-out-text="out"
        zoom-out-title="Out"></leaflet-zoom-control>
      <leaflet-attribution-control leaflet-prefix="Mine"></leaflet-attribution-control>
      <leaflet-fullscreen-control enter-text="+" enter-title="Enter" exit-text="-" exit-title="Exit"
        pseudo></leaflet-fullscreen-control>`);
    const scale = leafletOf(query(root, "leaflet-scale-control", ScaleControlElement));
    expect(scale.options).toMatchObject({
      position: "topright",
      maxWidth: 200,
      metric: false,
      imperial: true,
      updateWhenIdle: true,
    });
    expect(containerOf(scale).children).toHaveLength(1);
    const zoom = containerOf(leafletOf(query(root, "leaflet-zoom-control", ZoomControlElement)));
    expect([...zoom.children].map((one) => [one.innerHTML, one.getAttribute("title")])).toEqual([
      ["in", "In"],
      ["out", "Out"],
    ]);
    const credit = query(root, "leaflet-attribution-control", AttributionControlElement);
    expect(containerOf(leafletOf(credit)).textContent).toBe("Mine");
    const full = leafletOf(query(root, "leaflet-fullscreen-control", FullscreenControlElement));
    expect(full.options).toMatchObject({
      enterText: "+",
      enterTitle: "Enter",
      exitText: "-",
      exitTitle: "Exit",
      pseudo: true,
    });
  });

  it("move to another corner in place, and back to that of Leaflet", async () => {
    const { root, map } = inMap(
      `<leaflet-scale-control position="topright"></leaflet-scale-control>`,
    );
    const element = query(root, "leaflet-scale-control", ScaleControlElement);
    const scale = leafletOf(element);
    expect(corner(map, "top right")).toEqual(["scale"]);
    element.position = "bottomright";
    expect(element.leaflet).toBe(scale);
    expect([corner(map, "top right"), corner(map, "bottom right")]).toEqual([
      [],
      ["scale", "attribution"],
    ]);
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    element.setAttribute("position", "middle");
    expect(warn).toHaveBeenCalledOnce();
    await settle();
    expect(corner(map, "bottom left")).toEqual(["scale"]);
  });

  it("are there only directly in a map, and while they are in the document", async () => {
    const { root, element, map } = inMap(
      `<leaflet-pane name="p"><leaflet-scale-control></leaflet-scale-control></leaflet-pane>`,
    );
    const scale = query(root, "leaflet-scale-control", ScaleControlElement);
    expect(scale.leaflet).toBeUndefined();
    element.append(scale);
    expect(count(map, ".leaflet-control-scale")).toBe(1);
    scale.remove();
    expect(scale.leaflet).toBeUndefined();
    expect(count(map, ".leaflet-control-scale")).toBe(0);
    document.body.append(scale);
    await settle();
    expect(scale.leaflet).toBeUndefined();
  });

  it("go to the new map when the map is replaced", async () => {
    const { root, element, map } = inMap(`
      <leaflet-zoom-control position="topright"></leaflet-zoom-control>
      <leaflet-control><b id="a">a</b></leaflet-control>`);
    element.setAttribute("fade-animation", "false");
    await settle();
    const next = leafletOf(element);
    expect(next).not.toBe(map);
    expect(corner(next, "top right")).toEqual(["zoom", "a"]);
    expect(corner(next, "top left")).toEqual([]);
    expect(next.zoomControl).toBe(query(root, "leaflet-zoom-control", ZoomControlElement).leaflet);
    expect(map.zoomControl).not.toBe(next.zoomControl);
  });

  it("can be classes of your own", () => {
    class MilesElement extends ControlElement<ScaleControl> {
      protected override createControl(): ScaleControl {
        return new ScaleControl({ ...this.leafletOptions(), metric: false });
      }
    }
    customElements.define("x-miles", MilesElement);
    const { map } = inMap(`<x-miles position="topleft"></x-miles>`);
    expect(corner(map, "top left")).toEqual(["zoom", "scale"]);
  });
});

/** A control with an element that has an id. */
const custom = (id: string, position: string) =>
  `<leaflet-control position="${position}"><b id="${id}">${id}</b></leaflet-control>`;
const controlWith = (map: MapElement, index: number) => {
  const element = [...map.querySelectorAll("leaflet-control")][index];
  if (!element) throw new Error("Expected a control");
  return element;
};

describe("the order of controls in a corner", () => {
  it.each([
    ["top right", "topright", ["a", "b", "c"]],
    // The first is in the corner, and the others are above it, as Leaflet does it.
    ["bottom left", "bottomleft", ["c", "b", "a"]],
  ])("is that of the page in the %s, whenever they get there", async (name, position, expected) => {
    const { element, map } = inMap(["a", "b", "c"].map((id) => custom(id, position)).join(""));
    expect(corner(map, name)).toEqual(expected);
    const first = controlWith(element, 0);
    first.position = "topleft";
    first.position = position === "topright" ? "topright" : "bottomleft";
    expect(corner(map, name)).toEqual(expected);
    const second = controlWith(element, 1);
    second.remove();
    first.after(second);
    expect(corner(map, name)).toEqual(expected);
    first.remove();
    element.append(first);
    await settle();
    expect(new Set(corner(map, name))).toEqual(new Set(expected));
    expect(corner(map, name)).toEqual(position === "topright" ? ["b", "c", "a"] : ["a", "c", "b"]);
  });

  it("stays when a control is replaced", async () => {
    const { root, map } = inMap(`
      <leaflet-zoom-control position="topright"></leaflet-zoom-control>
      <leaflet-fullscreen-control position="topright"></leaflet-fullscreen-control>
      ${custom("a", "topright")}`);
    const zoom = query(root, "leaflet-zoom-control", ZoomControlElement);
    const before = leafletOf(zoom);
    zoom.zoomInTitle = "Closer";
    await settle();
    expect(zoom.leaflet).not.toBe(before);
    expect(corner(map, "top right")).toEqual(["zoom", "fullscreen", "a"]);
  });
});

describe("the controls that a map has on its own", () => {
  const KINDS = [
    ["zoom", "zoomControl", ZoomControlElement],
    ["attribution", "attributionControl", AttributionControlElement],
  ] as const;

  it.each(KINDS)("give their place to an element: %s", async (kind, option, type) => {
    const tag = `leaflet-${kind}-control`;
    const { root, element, map } = inMap(`<${tag} position="topright"></${tag}>`);
    const control = query<ControlElement>(root, tag, type);
    const selector = `.leaflet-control-${kind}`;
    expect(count(map, selector)).toBe(1);
    expect(corner(map, "top right")).toEqual([kind]);
    expect(map[option]).toBe(control.leaflet);
    // The option of the map is only about its own control.
    element[option] = false;
    expect([count(map, selector), map[option]]).toEqual([1, control.leaflet]);
    control.remove();
    expect([count(map, selector), map[option]]).toEqual([0, undefined]);
    element.append(control);
    element[option] = true;
    expect([count(map, selector), map[option]]).toEqual([1, control.leaflet]);
    control.remove();
    expect(count(map, selector)).toBe(1);
    expect(map[option]).toBeDefined();
    expect(map[option]).not.toBe(control.leaflet);
  });

  it.each(KINDS)("come back after the last of two elements: %s", (kind, option) => {
    const tag = `leaflet-${kind}-control`;
    const { root, map } = inMap(`<${tag}></${tag}><${tag} position="topright"></${tag}>`);
    const [first, second] = [...root.querySelectorAll(tag)];
    expect(count(map, `.leaflet-control-${kind}`)).toBe(2);
    second?.remove();
    expect(count(map, `.leaflet-control-${kind}`)).toBe(1);
    expect(map[option]).toBe(first && "leaflet" in first ? first.leaflet : undefined);
    first?.remove();
    expect(count(map, `.leaflet-control-${kind}`)).toBe(1);
    expect(map[option]).toBeDefined();
  });

  it.each([
    ["zoom", "top left", "topleft", ["zoom", "a"]],
    ["attribution", "bottom right", "bottomright", ["a", "attribution"]],
  ])("come back to the place that they had in the corner: %s", (kind, name, position, expected) => {
    const { element, map } = inMap(custom("a", position));
    expect(corner(map, name)).toEqual(expected);
    const control = document.createElement(`leaflet-${kind}-control`);
    element.append(control);
    control.remove();
    expect(corner(map, name)).toEqual(expected);
    element.setAttribute(`${kind}-control`, "false");
    expect(corner(map, name)).toEqual(["a"]);
    element.setAttribute(`${kind}-control`, "true");
    expect(corner(map, name)).toEqual(expected);
  });

  it("do not come back on a map that is gone", () => {
    for (const attributes of [`center="0, 0" zoom="2"`, ""]) {
      const { root, element, map } = inMap(
        `<leaflet-zoom-control></leaflet-zoom-control>`,
        attributes,
      );
      const add = vi.spyOn(map, "addControl");
      element.remove();
      expect(
        query(root.appendChild(element), "leaflet-zoom-control", ZoomControlElement).leaflet,
      ).toBeDefined();
      expect(add).not.toHaveBeenCalled();
      expect(count(leafletOf(element), ".leaflet-control-zoom")).toBe(1);
    }
  });

  it("have the credits of all layers, whenever the element comes", async () => {
    const { element, map } = inMap(
      `<leaflet-tile-layer url="/{z}/{x}/{y}.png" attribution="Tiles of X"></leaflet-tile-layer>`,
    );
    const control = document.createElement("leaflet-attribution-control");
    control.leafletPrefix = "Mine";
    element.append(control);
    const text = () => map.attributionControl?.getContainer()?.textContent;
    expect(text()).toBe("Mine | Tiles of X");
    const before = control.leaflet;
    control.leafletPrefix = false;
    expect([control.leaflet === before, text()]).toEqual([true, "Tiles of X"]);
    control.setAttribute("leaflet-prefix", "false");
    expect(text()).toBe("Tiles of X");
    control.setAttribute("leaflet-prefix", "Ours");
    expect(text()).toBe("Ours | Tiles of X");
    control.position = "topright";
    expect(text()).toBe("Ours | Tiles of X");
    control.remove();
    expect(text()).toMatch(/^Leaflet \| Tiles of X$/);
  });
});

describe("<leaflet-fullscreen-control>", () => {
  it("fills the window with the map, or with the element that it is given", async () => {
    const { root, map } = inMap(`<leaflet-fullscreen-control pseudo></leaflet-fullscreen-control>`);
    const element = query(root, "leaflet-fullscreen-control", FullscreenControlElement);
    leafletOf(element).toggle();
    const className = "leaflet-pseudo-fullscreen";
    expect(map.getContainer().classList.contains(className)).toBe(true);
    element.container = root;
    await settle();
    expect(map.getContainer().classList.contains(className)).toBe(false);
    leafletOf(element).toggle();
    expect(root.classList.contains(className)).toBe(true);
    element.remove();
    expect(root.classList.contains(className)).toBe(false);
  });
});

/** A map with one control of your own. */
const setup = (html = "<b>old</b>") => {
  const { root, element, map } = inMap(`<leaflet-control>${html}</leaflet-control>`);
  const control = query(root, "leaflet-control", CustomControlElement);
  return { element, map, control, shown: () => containerOf(leafletOf(control)) };
};

describe("<leaflet-control>", () => {
  it("shows its children on the map", () => {
    const { map, control, shown } = setup();
    expect(shown().innerHTML).toBe("<b>old</b>");
    expect(shown().classList.contains("leaflet-control")).toBe(true);
    expect(map.getContainer().contains(shown())).toBe(true);
    expect(control.childNodes).toHaveLength(0);
    expect(leafletOf(control).getPosition()).toBe("topright");
  });

  it("shows changes of its children, as they come in React", async () => {
    const { control, shown } = setup("");
    const [a, b] = ["a", "b"].map((text) => {
      const item = document.createElement("i");
      item.append(text);
      return item;
    }) as [HTMLElement, HTMLElement];
    control.append(a);
    await settle();
    expect(control.insertBefore(b, a)).toBe(b);
    expect(shown().textContent).toBe("ba");
    control.removeChild(a);
    expect(shown().textContent).toBe("b");
    control.replaceChild(a, b);
    expect(control.innerHTML).toBe("<i>a</i>");
    control.textContent = "new";
    expect([shown().innerHTML, control.textContent]).toEqual(["new", "new"]);
  });

  it("keeps the same children when it moves, and has them back when it is removed", async () => {
    const { element, control, shown } = setup(`<input value="1" />`);
    const input = query(shown(), "input", HTMLInputElement);
    control.position = "bottomleft";
    expect(shown().firstChild).toBe(input);
    element.setAttribute("fade-animation", "false");
    await settle();
    expect(shown().firstChild).toBe(input);
    control.remove();
    expect(control.firstChild).toBe(input);
  });

  it("keeps what happens in it from the map, but not from the page", () => {
    const { element, map, shown } = setup("<button>Go</button>");
    const button = query(shown(), "button", HTMLButtonElement);
    const onMap = vi.fn<(event: { type: string }) => void>();
    map.on("click", onMap).on("dblclick", onMap).on("contextmenu", onMap);
    const clicked = vi.fn<() => void>();
    document.body.addEventListener("click", clicked, { once: true });
    const wheel = vi.fn<() => void>();
    map.getContainer().addEventListener("wheel", wheel);
    for (const type of ["pointerdown", "pointerup", "click", "dblclick", "contextmenu"]) {
      button.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true }));
    }
    button.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 9 }));
    expect(onMap).not.toHaveBeenCalled();
    expect(wheel).not.toHaveBeenCalled();
    expect(clicked).toHaveBeenCalledOnce();
    map.getContainer().dispatchEvent(new PointerEvent("click", { bubbles: true }));
    expect(onMap).toHaveBeenCalledOnce();
    expect(element.zoom).toBe(2);
  });
});
