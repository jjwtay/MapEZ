// @vitest-environment jsdom
import { type Layer, LayersControl, type LayersControlOptions } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  type ControlElement,
  FeatureGroupElement,
  ImageOverlayElement,
  LayerElement,
  LayersControlElement,
  MapElement,
  MarkerElement,
  TileLayerElement,
} from "../src/index.js";
import { leafletOf, mount, query, settle } from "./helpers.js";

beforeEach(() => {
  // jsdom gives a map no size.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const URL = `url="https://tiles.example/{z}/{x}/{y}.png"`;
const tile = (id: string, attributes = "") =>
  `<leaflet-tile-layer id="${id}" ${URL} layer-name="${id}" ${attributes}></leaflet-tile-layer>`;
const pin = (id: string, attributes = `layer-name="${id}"`) =>
  `<leaflet-marker id="${id}" latlng="1, 2" ${attributes}></leaflet-marker>`;

/** A map with a layers control and the given children. */
async function inMap(html: string, attributes = "") {
  const root = mount(
    `<leaflet-map center="0, 0" zoom="2"><leaflet-layers-control ${attributes}></leaflet-layers-control>${html}</leaflet-map>`,
  );
  await settle();
  const element = query(root, "leaflet-map", MapElement);
  return {
    root,
    element,
    map: leafletOf(element),
    control: query(root, "leaflet-layers-control", LayersControlElement),
  };
}

const tiles = (root: ParentNode, id: string) => query(root, `#${id}`, TileLayerElement);
const marker = (root: ParentNode, id: string) => query(root, `#${id}`, MarkerElement);

/** The inputs of the control, which it only has while it is open. */
const inputsOf = (control: LayersControlElement): readonly HTMLInputElement[] => [
  ...(leafletOf(control).expand().getContainer()?.querySelectorAll("input") ?? []),
];

/** What the control says: `o` is a base layer and `x` another one, and capitals are on. */
const listOf = (control: LayersControlElement): readonly string[] =>
  inputsOf(control).map(({ type, checked, parentElement }) => {
    const kind = type === "radio" ? "o" : "x";
    return `${checked ? kind.toUpperCase() : kind} ${parentElement?.textContent?.trim()}`;
  });

const press = (control: LayersControlElement, name: string): void => {
  inputsOf(control)
    .find(({ parentElement }) => parentElement?.textContent?.trim() === name)
    ?.click();
};

/** The ids of the layers that are on the map. */
const shown = (root: ParentNode): readonly string[] => {
  const map = leafletOf(query(root, "leaflet-map", MapElement));
  return [...root.querySelectorAll("*")].flatMap((one) =>
    one instanceof LayerElement && one.leaflet && map.hasLayer(one.leaflet) ? [one.id] : [],
  );
};

describe("<leaflet-layers-control>", () => {
  it("is a control with the types of Leaflet", () => {
    expect(LayersControlElement.elementName).toBe("leaflet-layers-control");
    expect(document.createElement("leaflet-layers-control")).toBeInstanceOf(LayersControlElement);
    expectTypeOf<LayersControlElement>().toExtend<ControlElement>();
    expectTypeOf<LayersControlElement["leaflet"]>().toEqualTypeOf<LayersControl | undefined>();
    expectTypeOf<LayersControlElement["sortFunction"]>().toEqualTypeOf<
      LayersControlOptions["sortFunction"]
    >();
    expectTypeOf<LayerElement["layerName"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<LayerElement["baseLayer"]>().toEqualTypeOf<boolean | undefined>();
  });

  it("passes its options to Leaflet", async () => {
    const { control, map } = await inMap(
      tile("A", "base-layer"),
      `position="bottomleft" collapsed="false" collapse-delay="50" leaflet-title="Maps" hide-single-base`,
    );
    const layers = leafletOf(control);
    expect(layers).toBeInstanceOf(LayersControl);
    expect(layers.options).toMatchObject({
      position: "bottomleft",
      collapsed: false,
      collapseDelay: 50,
      title: "Maps",
      hideSingleBase: true,
    });
    const container = layers.getContainer();
    expect(container?.querySelector("a")?.title).toBe("Maps");
    expect(container?.classList.contains("leaflet-control-layers-expanded")).toBe(true);
    expect(
      container?.querySelector<HTMLElement>(".leaflet-control-layers-base")?.style,
    ).toMatchObject({ display: "none" });
    control.collapseDelay = 20;
    expect([control.leaflet === layers, layers.options.collapseDelay]).toEqual([true, 20]);
    expect(map.getContainer().contains(container ?? null)).toBe(true);
  });

  it("lists the layers with a name in the order of the page, wherever they are", async () => {
    const { root, element, control } = await inMap(
      `<leaflet-pane name="p">${tile("A", "base-layer")}${tile("B", "base-layer")}</leaflet-pane>
      <leaflet-feature-group id="G" layer-name="G">${pin("m")}${pin("x", "")}</leaflet-feature-group>
      ${pin("n", `layer-name="n" hidden`)}`,
    );
    const layers = control.leaflet;
    expect(listOf(control)).toEqual(["O A", "o B", "X G", "X m", "x n"]);
    marker(root, "x").layerName = "late";
    query(root, "#G", FeatureGroupElement).before(marker(root, "n"));
    await settle();
    expect(listOf(control)).toEqual(["O A", "o B", "x n", "X G", "X m", "X late"]);
    marker(root, "m").layerName = undefined;
    marker(root, "x").setAttribute("layer-name", "renamed");
    tiles(root, "A").remove();
    marker(root, "n").baseLayer = true;
    await settle();
    expect(listOf(control)).toEqual(["o B", "o n", "X G", "X renamed"]);
    marker(root, "x").layerName = "";
    element.insertAdjacentHTML("beforeend", pin("z"));
    await settle();
    expect(listOf(control)).toEqual(["o B", "o n", "X G", "X z"]);
    expect(control.leaflet).toBe(layers);
  });

  it("shows names as text, and not as HTML", async () => {
    const { control } = await inMap(
      `<leaflet-marker latlng="1, 2" layer-name="&lt;img src=x onerror=boom()&gt; &amp;amp; co"></leaflet-marker>`,
    );
    expect(listOf(control)).toEqual(["X <img src=x onerror=boom()> &amp; co"]);
    expect(leafletOf(control).getContainer()?.querySelector("img")).toBeNull();
  });

  it("sets `hidden` of a layer that a user turns off, which then stays off", async () => {
    const { root, element, control } = await inMap(`${pin("m")}${pin("n")}`);
    press(control, "m");
    expect([marker(root, "m").hidden, shown(root)]).toEqual([true, ["n"]]);
    marker(root, "m").alt = "changed";
    await settle();
    expect([listOf(control), shown(root)]).toEqual([["x m", "X n"], ["n"]]);
    element.worldCopyJump = true;
    await settle();
    expect([listOf(control), shown(root)]).toEqual([["x m", "X n"], ["n"]]);
    press(control, "m");
    expect([marker(root, "m").hidden, shown(root)]).toEqual([false, ["m", "n"]]);
  });

  it("switches base layers, and shows what `hidden` changes", async () => {
    const { root, control } = await inMap(
      `${tile("A", "base-layer")}${tile("B", "base-layer")}${pin("m")}`,
    );
    press(control, "B");
    expect([tiles(root, "A").hidden, tiles(root, "B").hidden]).toEqual([true, false]);
    expect(shown(root)).toEqual(["B", "m"]);
    tiles(root, "A").hidden = false;
    marker(root, "m").hidden = true;
    expect(listOf(control)).toEqual(["O A", "o B", "x m"]);
    expect(shown(root)).toEqual(["A"]);
  });

  it("keeps the focus and the list when nothing in it is different", async () => {
    const { root, control, element } = await inMap(`${pin("m")}${pin("n")}`);
    const [first] = inputsOf(control);
    first?.focus();
    first?.click();
    element.insertAdjacentHTML("beforeend", pin("x", ""));
    marker(root, "n").opacity = 0.5;
    await settle();
    expect(document.activeElement).toBe(first);
  });

  it("turns a layer in a group on and off in the group, and not with the group", async () => {
    const { root, control } = await inMap(
      `<leaflet-layer-group id="g" layer-name="g">${pin("m")}${pin("n")}</leaflet-layer-group>`,
    );
    press(control, "m");
    expect([marker(root, "m").hidden, shown(root)]).toEqual([true, ["g", "n"]]);
    press(control, "g");
    expect([root.querySelector<HTMLElement>("#g")?.hidden, shown(root)]).toEqual([true, []]);
    expect(marker(root, "n").hidden).toBe(false);
    press(control, "g");
    expect(shown(root)).toEqual(["g", "n"]);
    press(control, "m");
    press(control, "g");
    press(control, "g");
    expect(shown(root)).toEqual(["g", "m", "n"]);
  });

  it("turns a layer off again that was turned on alone, without its group", async () => {
    const { root, control } = await inMap(
      `<leaflet-layer-group id="g" layer-name="g" hidden>${pin("m")}</leaflet-layer-group>`,
    );
    press(control, "m");
    expect(shown(root)).toEqual(["m"]);
    marker(root, "m").hidden = true;
    expect(shown(root)).toEqual([]);
    marker(root, "m").hidden = false;
    press(control, "m");
    expect(shown(root)).toEqual(["m"]);
    marker(root, "m").remove();
    expect(
      leafletOf(query(root, "leaflet-map", MapElement)).getPane("markerPane")?.children,
    ).toHaveLength(0);
  });

  it("tells the map only of layers that are turned on or off, and not of replaced ones", async () => {
    const { root, map, control } = await inMap(
      `${tile("A", "base-layer")}${tile("B", "base-layer")}${pin("m")}${pin("n")}`,
    );
    const log: string[] = [];
    for (const type of ["overlayadd", "overlayremove", "baselayerchange"] as const) {
      map.on(type, ({ name }: { readonly name: string }) => log.push(`${type} ${name}`));
    }
    marker(root, "m").alt = "changed";
    marker(root, "n").remove();
    await settle();
    expect(log).toEqual([]);
    marker(root, "m").hidden = true;
    press(control, "m");
    press(control, "B");
    expect(log).toEqual(["overlayremove m", "overlayadd m", "baselayerchange B"]);
  });

  it("gives tiles and images a z-index in the order of the page, but keeps their own", async () => {
    const { root, control } = await inMap(
      `${tile("A")}${tile("B", `z-index="50"`)}
      <leaflet-layer-group layer-name="g">
        <leaflet-image-overlay id="i" url="a.png" bounds="0, 0, 1, 1"></leaflet-image-overlay>
        <leaflet-image-overlay id="j" url="a.png" bounds="0, 0, 1, 1" z-index="9"></leaflet-image-overlay>
        <leaflet-image-overlay id="k" url="a.png" bounds="0, 0, 1, 1"></leaflet-image-overlay>
      </leaflet-layer-group>${tile("C")}`,
    );
    const stack = () => [
      ...["A", "B", "C"].map((id) => Number(leafletOf(tiles(root, id)).options.zIndex)),
      ...["i", "j", "k"].map((id) =>
        Number(leafletOf(query(root, `#${id}`, ImageOverlayElement)).options.zIndex),
      ),
    ];
    const [a = 0, b, c = 0, i = 0, j, k = 0] = stack();
    expect([b, j]).toEqual([50, 9]);
    expect([a < i, i < k, k < c]).toEqual([true, true, true]);
    tiles(root, "A").before(tiles(root, "C"));
    await settle();
    const [a2 = 0, , c2 = 0] = stack();
    expect(c2).toBeLessThan(a2);
    press(control, "C");
    press(control, "C");
    expect(leafletOf(tiles(root, "C")).getContainer()?.style.zIndex).toBe(String(c2));
  });

  it("keeps the order of the page on the map when the list is sorted", async () => {
    const { root, control } = await inMap(`${tile("B")}${tile("A")}`, "sort-layers");
    expect(listOf(control)).toEqual(["X A", "X B"]);
    const [b = 0, a = 0] = ["B", "A"].map((id) => leafletOf(tiles(root, id)).options.zIndex);
    expect(b).toBeLessThan(a);
  });

  it("lists the layers once for all changes of a task", async () => {
    const { element, control } = await inMap(`${pin("m")}${pin("n")}`, "sort-layers");
    const compare = vi.fn<(...all: unknown[]) => number>(() => 0);
    control.sortFunction = compare;
    await settle();
    const once = compare.mock.calls.length;
    compare.mockClear();
    for (const one of element.querySelectorAll("leaflet-marker")) {
      one.hidden = true;
      one.baseLayer = true;
      one.layerName = `${one.id} again`;
    }
    await settle();
    expect(compare).toHaveBeenCalledTimes(once);
  });

  it("leaves the z-index alone without `auto-z-index`", async () => {
    const { root } = await inMap(`${tile("A")}${tile("B")}`, `auto-z-index="false"`);
    expect(["A", "B"].map((id) => leafletOf(tiles(root, id)).options.zIndex)).toEqual([1, 1]);
  });

  it("sorts by name, or as a function says, which gets the names as they are", async () => {
    const { control } = await inMap(
      `${pin("c")}<leaflet-marker latlng="1, 2" layer-name="a &amp; b"></leaflet-marker>${pin("b")}`,
    );
    const layers = control.leaflet;
    control.sortLayers = true;
    await settle();
    expect(listOf(control)).toEqual(["X a & b", "X b", "X c"]);
    const names = new Set<string>();
    control.sortFunction = (_a: Layer, _b: Layer, a: string, b: string) => {
      names.add(a).add(b);
      return b.localeCompare(a);
    };
    await settle();
    expect(listOf(control)).toEqual(["X c", "X b", "X a & b"]);
    expect(names).toEqual(new Set(["a & b", "b", "c"]));
    const [first] = inputsOf(control);
    first?.focus();
    control.sortFunction = (_a: Layer, _b: Layer, a: string, b: string) => b.localeCompare(a);
    await settle();
    expect(document.activeElement).toBe(first);
    control.sortLayers = undefined;
    await settle();
    expect(listOf(control)).toEqual(["X c", "X a & b", "X b"]);
    expect(control.leaflet).toBe(layers);
  });

  it("leaves the layers as they are when it goes, and lists them when it is back", async () => {
    const { root, element, control } = await inMap(`${pin("m")}${pin("n")}`, `collapsed="false"`);
    press(control, "m");
    control.remove();
    expect([control.leaflet, shown(root)]).toEqual([undefined, ["n"]]);
    marker(root, "n").layerName = "other";
    await settle();
    element.append(control);
    expect(listOf(control)).toEqual(["x m", "X other"]);
    element.worldCopyJump = true;
    await settle();
    expect(listOf(control)).toEqual(["x m", "X other"]);
    const second = document.createElement("leaflet-layers-control");
    element.append(second);
    press(second, "other");
    expect([listOf(control), listOf(second)]).toEqual([
      ["x m", "x other"],
      ["x m", "x other"],
    ]);
  });

  it("is only directly in a map", () => {
    const root = mount(
      `<leaflet-map><leaflet-pane><leaflet-layers-control></leaflet-layers-control></leaflet-pane></leaflet-map>`,
    );
    expect(query(root, "leaflet-layers-control", LayersControlElement).leaflet).toBeUndefined();
  });
});
