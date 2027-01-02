// @vitest-environment jsdom
import {
  Canvas,
  type CanvasOptions,
  CircleMarker,
  type Layer,
  Path,
  Renderer,
  type RendererOptions,
  SVG,
} from "leaflet";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  CanvasRendererElement,
  CircleElement,
  CircleMarkerElement,
  FeatureGroupElement,
  GeoJSONElement,
  LayerElement,
  LeafletElement,
  MapElement,
  MarkerElement,
  PaneElement,
  PolylineElement,
  PopupElement,
  RendererElement,
  ScaleControlElement,
  SVGRendererElement,
} from "../src/index.js";
import { leafletOf, mount, query, settle } from "./helpers.js";

beforeEach(() => {
  // jsdom gives a map no size, and has no canvas to draw on.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
  const context = new Proxy({}, { get: () => () => {}, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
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

/** What a shape is drawn with. */
const rendererOf = (shape: Layer): Renderer | undefined =>
  shape instanceof Path
    ? query(document, "leaflet-map", MapElement).leaflet?.getRenderer(shape)
    : undefined;

/** The renderers on a map. */
function renderersOf(element: MapElement): readonly Renderer[] {
  const found: Renderer[] = [];
  leafletOf(element).eachLayer((layer) => {
    if (layer instanceof Renderer) {
      found.push(layer);
    }
  });
  return found;
}

const circleIn = (root: ParentNode, selector = "leaflet-circle") =>
  query(root, selector, CircleElement);

/** Clicks the map at a place in pixels, where its middle is at 100, 50. */
const clickAt = (element: MapElement, x: number, y: number): void => {
  leafletOf(element)
    .getContainer()
    .dispatchEvent(
      new PointerEvent("click", { bubbles: true, cancelable: true, clientX: x, clientY: y }),
    );
};

const CIRCLE = `<leaflet-circle latlng="0, 0" radius="100000"></leaflet-circle>`;

/** A pane with a dot in the middle of the map, on a canvas. */
const dotIn = (id: string) => `<leaflet-pane name="${id}"><leaflet-canvas-renderer>
      <leaflet-circle-marker id="${id}" latlng="0, 0"></leaflet-circle-marker></leaflet-canvas-renderer></leaflet-pane>`;

const KINDS = [
  ["leaflet-canvas-renderer", CanvasRendererElement, Canvas],
  ["leaflet-svg-renderer", SVGRendererElement, SVG],
] as const;

describe.each(KINDS)("<%s>", (tag, type, leafletType) => {
  const rendererIn = (root: ParentNode, selector: string = tag) =>
    query<RendererElement>(root, selector, type);

  it("is the element of a renderer, which is no layer element", () => {
    expect(type.elementName).toBe(tag);
    expect(customElements.get(tag)).toBe(type);
    expect(document.createElement(tag)).toBeInstanceOf(RendererElement);
    expect(document.createElement(tag)).toBeInstanceOf(LeafletElement);
    expect(document.createElement(tag)).not.toBeInstanceOf(LayerElement);
  });

  it("draws the shapes that are in it, and no others", () => {
    const { root, element, map } = inMap(
      `<${tag} padding="0.5">${CIRCLE}<leaflet-polyline latlngs="[[0, 0], [1, 1]]"></leaflet-polyline></${tag}>
      <leaflet-circle id="other" latlng="0, 0" radius="5"></leaflet-circle>`,
    );
    const renderer = leafletOf(rendererIn(root));
    expect(renderer).toBeInstanceOf(leafletType);
    expect(renderer.options.padding).toBe(0.5);
    expect(map.hasLayer(renderer)).toBe(true);
    expect(rendererOf(leafletOf(circleIn(root)))).toBe(renderer);
    const line = root.querySelector("leaflet-polyline")?.leaflet;
    expect(line && rendererOf(line)).toBe(renderer);
    expect(rendererOf(leafletOf(circleIn(root, "#other")))).not.toBe(renderer);
    expect(renderersOf(element)).toHaveLength(2);
  });

  it("is in the pane of its parent, or in its own directly in a map", async () => {
    const { root } = inMap(
      `<leaflet-pane name="a"><${tag} id="a" pane="b">${CIRCLE}</${tag}></leaflet-pane>
      <leaflet-pane name="b"></leaflet-pane>
      <${tag} id="b" pane="b"><leaflet-marker latlng="0, 0"></leaflet-marker></${tag}><${tag} id="c"></${tag}>`,
    );
    const panes = () =>
      ["#a", "#b", "#c"].map((id) => leafletOf(rendererIn(root, id)).options.pane);
    expect(panes()).toEqual(["a", "b", "overlayPane"]);
    const marker = query(root, "leaflet-marker", MarkerElement);
    expect([leafletOf(circleIn(root)).options.pane, marker.leaflet?.options.pane]).toEqual([
      "a",
      "b",
    ]);
    rendererIn(root, "#b").setAttribute("pane", "a");
    await settle();
    expect([panes(), marker.leaflet?.options.pane]).toEqual([["a", "a", "overlayPane"], "a"]);
  });

  it("is on the map without shapes, so that the order is that of the page", () => {
    const { root, element } = inMap(`<${tag} id="a"></${tag}><${tag} id="b">${CIRCLE}</${tag}>`);
    const drawings = [...element.querySelectorAll(".leaflet-overlay-pane > *")];
    expect(drawings).toHaveLength(2);
    rendererIn(root, "#a").append(circleIn(root));
    expect([...element.querySelectorAll(".leaflet-overlay-pane > *")]).toEqual(drawings);
  });

  it("is replaced with its shapes for other options, and an open popup stays open", async () => {
    const { root, element, map } = inMap(
      `<${tag}><leaflet-circle latlng="0, 0" radius="9"><leaflet-popup open>text</leaflet-popup></leaflet-circle></${tag}>`,
    );
    const host = rendererIn(root);
    const before = leafletOf(host);
    host.padding = 1;
    await settle();
    const after = leafletOf(host);
    expect(after).not.toBe(before);
    expect(after.options.padding).toBe(1);
    expect(renderersOf(element)).toEqual([after]);
    const circle = leafletOf(circleIn(root));
    expect([rendererOf(circle) === after, map.hasLayer(circle)]).toEqual([true, true]);
    expect(leafletOf(query(root, "leaflet-popup", PopupElement)).isOpen()).toBe(true);
  });

  it("gives its shapes back to the map, or to another renderer, when they move", () => {
    const { root, element } = inMap(`<${tag} id="a">${CIRCLE}</${tag}><${tag} id="b"></${tag}>`);
    const circle = circleIn(root);
    rendererIn(root, "#b").append(circle);
    expect(rendererOf(leafletOf(circle))).toBe(rendererIn(root, "#b").leaflet);
    element.append(circle);
    const shown = rendererOf(leafletOf(circle));
    expect(shown).not.toBe(rendererIn(root, "#b").leaflet);
    expect(renderersOf(element)).toContain(shown);
    rendererIn(root, "#a").append(circle);
    expect(rendererOf(leafletOf(circle))).toBe(rendererIn(root, "#a").leaflet);
  });

  it("goes with its shapes when it is removed, and comes back with them", () => {
    const { root, element, map } = inMap(`<${tag}>${CIRCLE}</${tag}>`);
    const host = rendererIn(root);
    const circle = circleIn(root);
    const before = leafletOf(circle);
    host.remove();
    expect([host.leaflet, circle.leaflet, map.hasLayer(before)]).toEqual([
      undefined,
      undefined,
      false,
    ]);
    expect(renderersOf(element)).toEqual([]);
    element.append(host);
    expect(rendererOf(leafletOf(circle))).toBe(leafletOf(host));
    expect(renderersOf(element)).toEqual([host.leaflet]);
  });

  it("is on the new map when that is replaced", async () => {
    const { root, element, map } = inMap(`<leaflet-pane><${tag}>${CIRCLE}</${tag}></leaflet-pane>`);
    element.worldCopyJump = true;
    await settle();
    expect(element.leaflet).not.toBe(map);
    expect(renderersOf(element)).toEqual([rendererIn(root).leaflet]);
    expect(rendererOf(leafletOf(circleIn(root)))).toBe(rendererIn(root).leaflet);
  });

  it("works with groups, in it and around it", async () => {
    const { root, element } = inMap(
      `<leaflet-feature-group id="outer"><${tag}>${CIRCLE}
        <leaflet-feature-group id="inner"><leaflet-circle id="deep" latlng="0, 0" radius="5"></leaflet-circle></leaflet-feature-group>
      </${tag}></leaflet-feature-group>`,
    );
    const renderer = leafletOf(rendererIn(root));
    const [circle, deep] = [circleIn(root), circleIn(root, "#deep")];
    const outer = query(root, "#outer", FeatureGroupElement);
    const inner = query(root, "#inner", FeatureGroupElement);
    expect([circle, deep].map((one) => rendererOf(leafletOf(one)))).toEqual([renderer, renderer]);
    // So that the methods of the group, such as `getBounds`, are for its shapes.
    expect(leafletOf(outer).getLayers()).toEqual([circle.leaflet, inner.leaflet]);
    expect(leafletOf(inner).getLayers()).toEqual([deep.leaflet]);
    const map = leafletOf(element);
    outer.hidden = true;
    expect([circle, deep].map((one) => map.hasLayer(leafletOf(one)))).toEqual([false, false]);
    outer.hidden = false;
    expect([circle, deep].map((one) => map.hasLayer(leafletOf(one)))).toEqual([true, true]);
  });

  it("draws the shapes of GeoJSON, unless one has its own renderer", async () => {
    const own = new SVG();
    const { root } = inMap(`<${tag}><leaflet-geojson></leaflet-geojson></${tag}>`);
    const geojson = query(root, "leaflet-geojson", GeoJSONElement);
    geojson.pointToLayer = ({ properties }, latlng) =>
      new CircleMarker(latlng, properties["own"] ? { renderer: own } : {});
    geojson.data = [
      { type: "LineString", coordinates: [[0, 0], [1, 1]] }, // prettier-ignore
      { type: "Point", coordinates: [0, 0] },
      { type: "Feature", properties: { own: true }, geometry: { type: "Point", coordinates: [0, 0] } }, // prettier-ignore
    ];
    await settle();
    const renderer = leafletOf(rendererIn(root));
    expect(leafletOf(geojson).getLayers().map(rendererOf)).toEqual([renderer, renderer, own]);
  });

  it("leaves a shape with a `renderer` of its own, and the shapes of a renderer in it", async () => {
    const { root } = inMap(
      `<${tag} id="outer">${CIRCLE}<leaflet-svg-renderer id="inner"><leaflet-circle-marker latlng="0, 0"></leaflet-circle-marker></leaflet-svg-renderer></${tag}>`,
    );
    const inner = query(root, "#inner", SVGRendererElement);
    const dot = query(root, "leaflet-circle-marker", CircleMarkerElement);
    expect(rendererOf(leafletOf(dot))).toBe(inner.leaflet);
    const own = new SVG();
    const circle = circleIn(root);
    circle.renderer = own;
    await settle();
    expect(rendererOf(leafletOf(circle))).toBe(own);
    circle.renderer = undefined;
    await settle();
    expect(rendererOf(leafletOf(circle))).toBe(rendererIn(root, "#outer").leaflet);
  });

  it("can have popups and markers in it, but no panes or controls", () => {
    const { root, map } = inMap(
      `<${tag}><leaflet-marker latlng="0, 0"></leaflet-marker><leaflet-popup latlng="1, 1" open>text</leaflet-popup>
        <leaflet-pane name="p"></leaflet-pane><leaflet-scale-control></leaflet-scale-control></${tag}>`,
    );
    expect(map.hasLayer(leafletOf(query(root, "leaflet-marker", MarkerElement)))).toBe(true);
    expect(leafletOf(query(root, "leaflet-popup", PopupElement)).isOpen()).toBe(true);
    expect(query(root, "leaflet-pane", PaneElement).leaflet).toBeUndefined();
    expect(query(root, "leaflet-scale-control", ScaleControlElement).leaflet).toBeUndefined();
  });

  it("is nothing outside of a map", () => {
    const root = mount(`<${tag}>${CIRCLE}</${tag}>`);
    expect([rendererIn(root).leaflet, circleIn(root).leaflet]).toEqual([undefined, undefined]);
  });
});

describe("<leaflet-canvas-renderer>", () => {
  it("has the types of Leaflet", () => {
    expectTypeOf<CanvasRendererElement["leaflet"]>().toEqualTypeOf<Canvas | undefined>();
    expectTypeOf<SVGRendererElement["leaflet"]>().toEqualTypeOf<SVG | undefined>();
    expectTypeOf<CanvasRendererElement["tolerance"]>().toEqualTypeOf<CanvasOptions["tolerance"]>();
    expectTypeOf<SVGRendererElement["padding"]>().toEqualTypeOf<RendererOptions["padding"]>();
  });

  it("dispatches clicks on the shapes, within the tolerance, which can change", async () => {
    const { root, element } = inMap(
      `<leaflet-canvas-renderer><leaflet-polyline latlngs="[[0, -20], [0, 20]]" weight="2"></leaflet-polyline></leaflet-canvas-renderer>`,
    );
    const click = vi.fn<(event: MouseEvent) => void>();
    query(root, "leaflet-polyline", PolylineElement).addEventListener("click", click);
    clickAt(element, 105, 50);
    expect(click).toHaveBeenCalledTimes(1);
    clickAt(element, 105, 60);
    expect(click).toHaveBeenCalledTimes(1);
    query(root, "leaflet-canvas-renderer", CanvasRendererElement).tolerance = 15;
    await settle();
    clickAt(element, 105, 60);
    expect(click).toHaveBeenCalledTimes(2);
  });

  it("finds the shape on top after the panes get another order", async () => {
    const { root, element } = inMap(dotIn("a") + dotIn("b"));
    const clicked: string[] = [];
    for (const dot of root.querySelectorAll("leaflet-circle-marker")) {
      dot.addEventListener("click", () => clicked.push(dot.id));
    }
    clickAt(element, 100, 50);
    element.prepend(query(root, `[name="b"]`, PaneElement));
    await settle();
    clickAt(element, 100, 50);
    expect(clicked).toEqual(["b", "a"]);
  });

  it("can be the renderer of a plugin", async () => {
    class SlowCanvas extends Canvas {}
    class SlowCanvasElement extends RendererElement<SlowCanvas> {
      protected override createRenderer(): SlowCanvas {
        return new SlowCanvas(this.leafletOptions<CanvasOptions>());
      }
    }
    customElements.define("slow-canvas", SlowCanvasElement);
    const { root } = inMap(
      `<leaflet-pane name="p"><slow-canvas padding="2">${CIRCLE}</slow-canvas></leaflet-pane>`,
    );
    const host = query(root, "slow-canvas", SlowCanvasElement);
    expectTypeOf(host.leaflet).toEqualTypeOf<SlowCanvas | undefined>();
    expect(leafletOf(host).options).toMatchObject({ pane: "p", padding: 2 });
    expect(rendererOf(leafletOf(circleIn(root)))).toBe(host.leaflet);
  });
});
