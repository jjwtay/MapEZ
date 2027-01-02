// @vitest-environment jsdom
import { FeatureGroup, type Layer, LayerGroup } from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  CircleElement,
  CustomControlElement,
  FeatureGroupElement,
  GroupElement,
  LayerElement,
  type LayerGroupEvent,
  LayerGroupElement,
  MapElement,
  MarkerElement,
  PaneElement,
  PopupElement,
  TileLayerElement,
  TooltipElement,
} from "../src/index.js";
import { inPane, leafletOf, mount, query, settle } from "./helpers.js";

let log: string[] = [];

beforeEach(() => {
  log = [];
  // jsdom gives a map no size.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** A map with the given children. */
function inMap(html: string) {
  const root = mount(`<leaflet-map center="0, 0" zoom="2">${html}</leaflet-map>`);
  const element = query(root, "leaflet-map", MapElement);
  return { root, element, map: leafletOf(element) };
}

const marker = (root: ParentNode, id: string): MarkerElement =>
  query(root, `#${id}`, MarkerElement);

const pointer = (layer: Layer, type: string): void => {
  layer
    .getElement?.()
    ?.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, detail: 0 }));
};

const stop = (event: Event): void => event.stopPropagation();

/** The panes that Leaflet has for the markers `a`, `b` and `c`. */
const panesOf = (root: ParentNode) =>
  ["a", "b", "c"].map((id) => leafletOf(marker(root, id)).options.pane);

const click = (element: MarkerElement | CircleElement): void => {
  pointer(leafletOf<Layer>(element), "click");
};

const MARKERS = `<leaflet-marker id="a" latlng="0, 0"></leaflet-marker>
  <leaflet-marker id="b" latlng="10, 20"></leaflet-marker>`;

const KINDS = [
  ["leaflet-layer-group", LayerGroupElement, LayerGroup],
  ["leaflet-feature-group", FeatureGroupElement, FeatureGroup],
] as const;

describe.each(KINDS)("<%s>", (tag, type, leafletType) => {
  const group = (html: string, attributes = "") => `<${tag} id="g" ${attributes}>${html}</${tag}>`;
  const groupIn = (root: ParentNode) => query<GroupElement>(root, "#g", type);

  it("is a layer element, and a group of Leaflet", () => {
    expect(type.elementName).toBe(tag);
    expect(customElements.get(tag)).toBe(type);
    const { root } = inPane(group(""));
    expect(groupIn(root)).toBeInstanceOf(GroupElement);
    expect(groupIn(root)).toBeInstanceOf(LayerElement);
    expect(leafletOf(groupIn(root)).constructor).toBe(leafletType);
  });

  it("has the layers of the elements in it, which are on the map with it", async () => {
    const { root, map } = inMap(group(MARKERS));
    const leaflet = leafletOf(groupIn(root));
    const [a, b] = [marker(root, "a"), marker(root, "b")];
    expect(leaflet.getLayers()).toEqual([a.leaflet, b.leaflet]);
    expect(map.hasLayer(leafletOf(a))).toBe(true);
    leaflet.remove();
    expect(map.hasLayer(leafletOf(a))).toBe(false);
    leaflet.addTo(map);
    expect(map.hasLayer(leafletOf(a))).toBe(true);
  });

  it("follows elements that come, go and move", async () => {
    const { root, element, map } = inMap(`${group(MARKERS)}<${tag} id="other"></${tag}>`);
    const other = query<GroupElement>(root, "#other", type);
    const [a, b] = [marker(root, "a"), marker(root, "b")];
    const leaflet = leafletOf(groupIn(root));
    b.remove();
    expect(b.leaflet).toBeUndefined();
    expect(leaflet.getLayers()).toEqual([a.leaflet]);
    other.append(a, b);
    expect(leaflet.getLayers()).toEqual([]);
    expect(leafletOf(other).getLayers()).toEqual([a.leaflet, b.leaflet]);
    element.append(a);
    expect(leafletOf(other).getLayers()).toEqual([b.leaflet]);
    expect(map.hasLayer(leafletOf(a))).toBe(true);
    await settle();
    expect(leafletOf(other).getLayers()).toEqual([b.leaflet]);
  });

  it("takes its layers along when it is removed, and brings them back as they were", () => {
    const { root, element, map } = inMap(group(MARKERS));
    const a = marker(root, "a");
    const old = leafletOf(a);
    old.setLatLng([5, 5]);
    const removed = groupIn(root);
    removed.remove();
    expect([removed.leaflet, a.leaflet, map.hasLayer(old)]).toEqual([undefined, undefined, false]);
    element.append(removed);
    expect(leafletOf(a).getLatLng()).toMatchObject({ lat: 5, lng: 5 });
    expect(leafletOf(removed).hasLayer(leafletOf(a))).toBe(true);
  });

  it("keeps its layers when it or the map is replaced", async () => {
    const { root, element } = inMap(group(MARKERS));
    const one = groupIn(root);
    const before = leafletOf(one);
    one.attribution = "Mine";
    await settle();
    expect(one.leaflet).not.toBe(before);
    expect(before.getLayers()).toEqual([]);
    expect(leafletOf(one).getLayers()).toHaveLength(2);
    expect(leafletOf(element).attributionControl?.getContainer()?.textContent).toContain("Mine");
    element.setAttribute("fade-animation", "false");
    await settle();
    const map = leafletOf(element);
    expect(
      leafletOf(one)
        .getLayers()
        .map((layer) => map.hasLayer(layer)),
    ).toEqual([true, true]);
  });

  it("passes a pane on to its layers, also through other groups", async () => {
    const inner = `<leaflet-layer-group id="inner">${MARKERS}</leaflet-layer-group>`;
    const { root } = inPane(
      group(`${inner}<leaflet-marker id="c" latlng="0, 0" pane="popupPane">`),
    );
    expect(panesOf(root)).toEqual(["p", "p", "p"]);
    const own = inMap(group(`${inner}<leaflet-marker id="c" latlng="0, 0" pane="popupPane">`)).root;
    expect(panesOf(own)).toEqual(["markerPane", "markerPane", "popupPane"]);
    groupIn(own).pane = "shadowPane";
    await settle();
    expect(panesOf(own)).toEqual(["shadowPane", "shadowPane", "shadowPane"]);
  });

  it("has no panes and no controls in it", () => {
    const { root, map } = inMap(
      group(`<leaflet-pane name="x">${MARKERS}</leaflet-pane>
        <leaflet-control>text</leaflet-control>`),
    );
    expect(query(root, "leaflet-pane", PaneElement).leaflet).toBeUndefined();
    expect(map.getPane("x")).toBeUndefined();
    expect(query(root, "leaflet-control", CustomControlElement).leaflet).toBeUndefined();
  });
});

/** Two markers in a group in a group, all with listeners that write to the log. */
const nested = (...listening: readonly string[]) => {
  const { root, map } = inMap(
    `<leaflet-feature-group id="outer"><leaflet-feature-group id="inner">${MARKERS}
    </leaflet-feature-group></leaflet-feature-group>`,
  );
  for (const id of listening) {
    query(root, `#${id}`, LayerElement).addEventListener("click", () => log.push(id));
  }
  return { root, map };
};

describe("the events of a <leaflet-feature-group>", () => {
  it("are those of all layers in it, with the layer", () => {
    const { root } = nested();
    const seen: LayerGroupEvent[] = [];
    const [outer, inner] = ["outer", "inner"].map((id) =>
      query(root, `#${id}`, FeatureGroupElement),
    );
    inner?.addEventListener("click", (event) => seen.push(event));
    outer?.addEventListener("click", (event) => seen.push(event));
    const b = marker(root, "b");
    click(b);
    expect(seen.map(({ layer }) => layer)).toEqual([b.leaflet, inner?.leaflet]);
    expect(seen[0]?.latlng).toMatchObject({ lat: 10, lng: 20 });
    expect(seen[0]?.originalEvent.target).toBe(leafletOf(b).getElement());
    expectTypeOf<LayerGroupEvent["layer"]>().toEqualTypeOf<Layer>();
  });

  it("come after those of the layer, from the inside to the outside, and once", () => {
    const { root, map } = nested("outer", "b", "inner");
    leafletOf(query(root, "#outer", FeatureGroupElement)).on("click", () => log.push("leaflet"));
    map.on("click", () => log.push("map"));
    click(marker(root, "b"));
    expect(log).toEqual(["b", "inner", "leaflet", "outer"]);
    click(marker(root, "a"));
    expect(log.slice(4)).toEqual(["inner", "leaflet", "outer"]);
  });

  it("stop where a listener stops them, also for popups", () => {
    const { root, map } = nested("outer", "inner");
    const outer = query(root, "#outer", FeatureGroupElement);
    const popup = document.createElement("leaflet-popup");
    popup.append("text");
    outer.append(popup);
    const b = marker(root, "b");
    b.addEventListener("click", stop);
    click(b);
    expect([log, leafletOf(popup).isOpen()]).toEqual([[], false]);
    b.removeEventListener("click", stop);
    query(root, "#inner", FeatureGroupElement).addEventListener("click", stop);
    click(b);
    expect([log, leafletOf(popup).isOpen()]).toEqual([["inner"], false]);
    expect(map.hasLayer(leafletOf(popup))).toBe(false);
  });

  it("go on to the map from a shape, unless a listener stops them", () => {
    const { root, map } = inMap(
      `<leaflet-feature-group><leaflet-circle latlng="0, 0" radius="5000"></leaflet-circle>
      </leaflet-feature-group>`,
    );
    const group = query(root, "leaflet-feature-group", FeatureGroupElement);
    map.on("click", () => log.push("map"));
    group.addEventListener("click", () => log.push("group"));
    const circle = query(root, "leaflet-circle", CircleElement);
    click(circle);
    expect(log).toEqual(["group", "map"]);
    group.addEventListener("click", (event) => event.stopPropagation());
    click(circle);
    expect(log).toEqual(["group", "map", "group"]);
  });

  it("do not come out of a <leaflet-layer-group>, as in Leaflet", () => {
    const { root } = inMap(
      `<leaflet-feature-group id="f"><leaflet-layer-group id="l">${MARKERS}
      </leaflet-layer-group></leaflet-feature-group>`,
    );
    for (const id of ["f", "l"]) {
      query(root, `#${id}`, GroupElement).addEventListener("click", () => log.push(id));
    }
    click(marker(root, "a"));
    expect(log).toEqual([]);
  });

  it("no longer come from a layer that has left", () => {
    const { root, element } = inMap(`<leaflet-feature-group>${MARKERS}</leaflet-feature-group>`);
    query(root, "leaflet-feature-group", FeatureGroupElement).addEventListener("click", () =>
      log.push("group"),
    );
    const a = marker(root, "a");
    element.append(a);
    click(a);
    expect(log).toEqual([]);
    click(marker(root, "b"));
    expect(log).toEqual(["group"]);
  });

  it("have the hit of a layer that says what is where, and ask it", () => {
    const { root, map } = inMap(
      `<leaflet-feature-group><leaflet-tile-layer url="/{z}/{x}/{y}.png"></leaflet-tile-layer>
      <leaflet-popup>text</leaflet-popup></leaflet-feature-group>`,
    );
    const tiles = query(root, "leaflet-tile-layer", TileLayerElement);
    tiles.hitTest = ({ x }) => (x < 50 ? { x } : undefined);
    const seen: LayerGroupEvent[] = [];
    query(root, "leaflet-feature-group", FeatureGroupElement).addEventListener("click", (event) =>
      seen.push(event),
    );
    const at = (clientX: number) => {
      const place = { bubbles: true, cancelable: true, clientX, clientY: 5 };
      for (const type of ["pointerdown", "pointerup"]) {
        map
          .getContainer()
          .dispatchEvent(new PointerEvent(type, { ...place, pointerType: "mouse" }));
      }
      map.getContainer().dispatchEvent(new MouseEvent("click", { ...place, detail: 1 }));
    };
    at(60);
    expect(seen).toEqual([]);
    at(10);
    expect(seen.map(({ layer, hit }) => [layer, hit])).toEqual([[tiles.leaflet, { x: 10 }]]);
    const popup = leafletOf(query(root, "leaflet-popup", PopupElement));
    const first = popup.getLatLng();
    expect(popup.isOpen()).toBe(true);
    // Another hit of the same layer moves the popup, and does not close it.
    at(20);
    expect(popup.isOpen()).toBe(true);
    expect(popup.getLatLng()).not.toEqual(first);
  });
});

/** A feature group with a popup or a tooltip before its markers. */
const withOverlay = (overlay: string) => {
  const { root, element } = inMap(
    `<leaflet-feature-group>${overlay}${MARKERS}</leaflet-feature-group>`,
  );
  const group = query(root, "leaflet-feature-group", FeatureGroupElement);
  return { root, element, group, a: marker(root, "a"), b: marker(root, "b") };
};

const latLngOf = ({ leaflet }: PopupElement | TooltipElement) => leaflet?.getLatLng();

describe("popups and tooltips in a <leaflet-feature-group>", () => {
  it("open on the layer that was clicked or hovered", async () => {
    const { root, a, b } = withOverlay(
      `<leaflet-popup>text</leaflet-popup><leaflet-tooltip>tip</leaflet-tooltip>`,
    );
    const popup = query(root, "leaflet-popup", PopupElement);
    click(b);
    expect(leafletOf(popup).getLatLng()).toMatchObject({ lat: 10, lng: 20 });
    await settle();
    expect(popup.open).toBe(true);
    click(a);
    expect(leafletOf(popup).getLatLng()).toMatchObject({ lat: 0, lng: 0 });
    const tooltip = leafletOf(query(root, "leaflet-tooltip", TooltipElement));
    pointer(leafletOf(b), "pointerover");
    expect([tooltip.isOpen(), tooltip.getLatLng()]).toMatchObject([true, { lat: 10, lng: 20 }]);
  });

  it.each([
    ["an open popup", "leaflet-popup", "open", PopupElement],
    ["a permanent tooltip", "leaflet-tooltip", "permanent", TooltipElement],
  ])("%s waits for the first layer", async (_, tag, attribute, type) => {
    const { root, group, a, b } = withOverlay(`<${tag} ${attribute}>text</${tag}>`);
    const overlay = query<PopupElement | TooltipElement>(root, tag, type);
    expect(overlay.leaflet?.isOpen()).toBe(true);
    await settle();
    expect(overlay.open).toBe(true);
    a.remove();
    b.remove();
    overlay.open = false;
    await settle();
    overlay.open = true;
    group.append(b);
    expect(latLngOf(overlay)).toMatchObject({ lat: 10, lng: 20 });
    expect(overlay.leaflet?.isOpen()).toBe(true);
    // It waits no more, so it stays closed once it is closed.
    overlay.leaflet?.close();
    await settle();
    group.append(a);
    expect(overlay.leaflet?.isOpen()).toBe(false);
  });

  it("close when the group is replaced, and do not jump to its first layer", async () => {
    const { root, group, b } = withOverlay(`<leaflet-popup>text</leaflet-popup>`);
    const popup = query(root, "leaflet-popup", PopupElement);
    click(b);
    await settle();
    group.attribution = "Mine";
    await settle();
    expect([leafletOf(popup).isOpen(), popup.hasAttribute("open")]).toEqual([false, false]);
    click(marker(root, "b"));
    expect(leafletOf(popup).getLatLng()).toMatchObject({ lat: 10, lng: 20 });
  });

  it("stand alone in a <leaflet-layer-group>, whose layers have no events for it", () => {
    const { root } = inMap(
      `<leaflet-layer-group>${MARKERS}<leaflet-popup latlng="1, 2" open>text</leaflet-popup>
      </leaflet-layer-group>`,
    );
    const popup = leafletOf(query(root, "leaflet-popup", PopupElement));
    expect([popup.isOpen(), popup.getLatLng()]).toMatchObject([true, { lat: 1, lng: 2 }]);
    const nowhere = document.createElement("leaflet-popup");
    query(root, "leaflet-layer-group", LayerGroupElement).append(nowhere);
    expect(nowhere.leaflet).toBeUndefined();
  });

  it("have the content that `contentOf` gives for the layer, as text or nodes", async () => {
    const { root, a, b } = withOverlay(`<leaflet-popup><i>none</i></leaflet-popup>`);
    const popup = query(root, "leaflet-popup", PopupElement);
    const text = () => popup.leaflet?.getElement()?.querySelector(".leaflet-popup-content");
    const before = popup.leaflet;
    popup.contentOf = (layer) => (layer === b.leaflet ? "<b>b</b>" : undefined);
    click(b);
    expect(text()?.textContent).toBe("<b>b</b>");
    click(a);
    expect(text()?.textContent).toBe("");
    popup.contentOf = () => document.createElement("hr");
    expect(text()?.querySelector("hr")).not.toBeNull();
    popup.contentOf = undefined;
    expect(text()?.textContent).toBe("none");
    await settle();
    expect(popup.leaflet).toBe(before);
    expect(popup.open).toBe(true);
    expectTypeOf<PopupElement["contentOf"]>().toEqualTypeOf<
      ((layer: Layer) => string | Node | null | undefined) | undefined
    >();
  });
});

it("`contentOf` works for the popup of a single layer too", () => {
  const { root } = inPane(
    `<leaflet-marker latlng="3, 4"><leaflet-popup></leaflet-popup></leaflet-marker>`,
  );
  const popup = query(root, "leaflet-popup", PopupElement);
  popup.contentOf = (layer) => `at ${"getLatLng" in layer ? "a place" : "none"}`;
  popup.open = true;
  expect(leafletOf(popup).getElement()?.textContent).toContain("at a place");
});
