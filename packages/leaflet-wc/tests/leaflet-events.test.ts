// @vitest-environment jsdom
import {
  FeatureGroup,
  ImageOverlay,
  type LatLng,
  type Layer,
  Marker,
  Point,
  Popup,
  TileLayer,
  Tooltip,
} from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ArcGISMapLayerElement,
  FeatureGroupElement,
  GeoJSONElement,
  ImageOverlayElement,
  type LayerElement,
  type LeafletElementEvent,
  MapElement,
  type MapPointerEvent,
  MarkerElement,
  PolygonElement,
  PopupElement,
  TileLayerElement,
  TooltipElement,
} from "../src/index.js";
import { inPane, leafletOf, mount, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const TILES = `<leaflet-tile-layer url="https://tiles.example/{z}/{x}/{y}.png"></leaflet-tile-layer>`;
const MARKER = `<leaflet-marker latlng="10, 20"><leaflet-popup auto-pan="false">Hi</leaflet-popup></leaflet-marker>`;

/** Writes down the events of an element. */
function log(element: HTMLElement, ...types: readonly string[]): string[] {
  const seen: string[] = [];
  for (const type of types) element.addEventListener(type, () => seen.push(type));
  return seen;
}

/** Waits for one event of an element. */
function last(element: HTMLElement, type: string): () => Event {
  let event: Event | undefined;
  element.addEventListener(type, (one) => (event = one));
  return () => {
    if (!event) throw new Error(`No ${type}`);
    return event;
  };
}

const markerIn = (html = MARKER) => {
  const { root, map } = inPane(html);
  const element = query(root, "leaflet-marker", MarkerElement);
  return { root, map, element, popup: () => query(root, "leaflet-popup", PopupElement) };
};

/** An element that is not in the document yet, in a map. */
function upcoming<E extends Element>(
  html: string,
  selector: string,
  type: abstract new (...args: never[]) => E,
) {
  const host = document.createElement("div");
  host.innerHTML = `<leaflet-map center="0, 0" zoom="2">${html}</leaflet-map>`;
  // So that the elements have their class, though they have nothing to do yet.
  customElements.upgrade(host);
  const element = query(host, selector, type);
  return {
    element,
    map: query(host, "leaflet-map", MapElement),
    show: () => document.body.append(host),
  };
}

const at = (target: Element, type: string, init: PointerEventInit = {}): PointerEvent => {
  const event = new PointerEvent(type, { bubbles: true, cancelable: true, detail: 1, ...init });
  target.dispatchEvent(event);
  return event;
};

// Only the types matter, so nobody calls these.
const listenToMap = (map: MapElement) => {
  map.addEventListener("moveend", (event) => {
    expectTypeOf(event.originalEvent).toEqualTypeOf<Event | undefined>();
    expectTypeOf(event.type).toEqualTypeOf<string>();
    expectTypeOf(event.target).toEqualTypeOf<EventTarget | null>();
    expectTypeOf(event).toExtend<Event>();
  });
  map.addEventListener("popupopen", ({ popup }) => expectTypeOf(popup).toEqualTypeOf<Popup>());
  map.addEventListener("tooltipclose", ({ tooltip }) =>
    expectTypeOf(tooltip).toEqualTypeOf<Tooltip>(),
  );
  map.addEventListener("layeradd", ({ layer }) => expectTypeOf(layer).toEqualTypeOf<Layer>());
  map.addEventListener("overlayadd", ({ name }) => expectTypeOf(name).toEqualTypeOf<string>());
  map.addEventListener("locationfound", ({ latlng }) =>
    expectTypeOf(latlng).toEqualTypeOf<LatLng>(),
  );
  map.addEventListener("click", (event) => {
    expectTypeOf(event).toEqualTypeOf<MapPointerEvent>();
    expectTypeOf(event.latlng).toEqualTypeOf<LatLng | undefined>();
  });
};

const listenToLayers = (
  marker: MarkerElement,
  tiles: TileLayerElement,
  image: ImageOverlayElement,
  layer: LayerElement,
) => {
  marker.addEventListener("dragend", ({ distance }) => expectTypeOf(distance).toBeNumber());
  marker.addEventListener("move", ({ latlng }) => expectTypeOf(latlng).toEqualTypeOf<LatLng>());
  tiles.addEventListener("tileerror", ({ error, tile }) => {
    expectTypeOf(error).toBeUnknown();
    expectTypeOf(tile).toEqualTypeOf<HTMLElement>();
  });
  image.addEventListener("error", (event) => expectTypeOf(event).toExtend<Event>());
  layer.addEventListener("popupopen", ({ popup }) => expectTypeOf(popup).toEqualTypeOf<Popup>());
  for (const one of [marker, tiles, image]) {
    one.addEventListener("tooltipopen", ({ tooltip }) =>
      expectTypeOf(tooltip).toEqualTypeOf<Tooltip>(),
    );
  }
};

describe("the events of Leaflet on <leaflet-map>", () => {
  it("are those of a move and a zoom, in the order of Leaflet", () => {
    const { map } = inPane("");
    const seen = log(map, "movestart", "move", "moveend", "zoomstart", "zoom", "zoomend");
    map.leaflet?.setZoom(3, { animate: false });
    expect(seen).toEqual(["zoomstart", "movestart", "zoom", "move", "zoomend", "moveend"]);
    seen.length = 0;
    map.leaflet?.panBy([10, 0], { animate: false });
    expect(seen).toEqual(["movestart", "move", "moveend"]);
  });

  it.each([
    ["dragstart", {}],
    ["drag", { originalEvent: new Event("pointermove") }],
    ["dragend", { distance: 12 }],
    ["resize", { oldSize: new Point(1, 1), newSize: new Point(2, 2) }],
    ["locationfound", { accuracy: 5, timestamp: 7 }],
    ["locationerror", { message: "No", code: 2 }],
    ["boxzoomstart", {}],
    ["boxzoomend", { boxZoomBounds: {} }],
    ["enterfullscreen", {}],
    ["exitfullscreen", {}],
    ["baselayerchange", { layer: {}, name: "Map" }],
    ["overlayadd", { layer: {}, name: "Pins" }],
    ["overlayremove", { layer: {}, name: "Pins" }],
  ])("has %s with its data on the event", (type, data) => {
    const { map } = inPane("");
    const event = last(map, type);
    const anyMap: { fire(type: string, data: object): unknown } = leafletOf(map);
    anyMap.fire(type, data);
    expect(event()).toMatchObject({ ...data, type, target: map, bubbles: false });
    expect(event()).toBeInstanceOf(Event);
    for (const name of ["sourceTarget", "propagatedFrom"]) expect(event()).not.toHaveProperty(name);
  });

  it("tells of layers, popups and tooltips", () => {
    const { map, element, popup } = markerIn();
    const layer = last(map, "layeradd");
    const [open, close] = [last(map, "popupopen"), last(map, "popupclose")];
    map.insertAdjacentHTML("beforeend", TILES);
    return settle().then(() => {
      expect(layer()).toMatchObject({
        layer: query(map, "leaflet-tile-layer", TileLayerElement).leaflet,
      });
      leafletOf(element).openPopup();
      expect(open()).toMatchObject({ popup: popup().leaflet });
      leafletOf(element).closePopup();
      expect(close()).toMatchObject({ popup: popup().leaflet });
    });
  });

  it("do not come from the first view, and go on with another map", async () => {
    const { element, show } = upcoming("", "leaflet-map", MapElement);
    const seen = log(element, "moveend", "zoomend", "layerremove", "load", "unload");
    show();
    expect(seen).toEqual([]);
    const before = leafletOf(element);
    element.worldCopyJump = true;
    await settle();
    const after = leafletOf(element);
    expect(after).not.toBe(before);
    expect(seen).toEqual([]);
    after.panBy([10, 0], { animate: false });
    expect(seen).toEqual(["moveend"]);
    before.fire("moveend");
    expect(seen).toEqual(["moveend"]);
  });

  it("can be a property, for those the browser knows", () => {
    const { map } = inPane("");
    const handler = vi.fn<(event: Event) => void>();
    Object.assign(map, { ondragend: handler });
    leafletOf(map).fire("dragend", { distance: 3 });
    expect(handler.mock.calls[0]?.[0]).toMatchObject({ distance: 3 });
  });

  it("have types", () => {
    expectTypeOf(listenToMap).returns.toBeVoid();
    expectTypeOf<
      LeafletElementEvent<{ type: string; popup: Popup }>["popup"]
    >().toEqualTypeOf<Popup>();
  });
});

describe("pointer events of <leaflet-map>", () => {
  it.each(["click", "dblclick", "pointerdown", "pointerup", "pointermove", "contextmenu"])(
    "have where they are on the map: %s",
    (type) => {
      const { map } = inPane("");
      const event = last(map, type);
      const original = at(leafletOf(map).getContainer(), type, { clientX: 30, clientY: 20 });
      expect(event()).toBe(original);
      const { latlng, containerPoint, layerPoint } = event() as MapPointerEvent;
      expect(containerPoint).toEqual(new Point(30, 20));
      expect(layerPoint).toBeInstanceOf(Point);
      expect(latlng?.distanceTo(leafletOf(map).containerPointToLatLng([30, 20]))).toBe(0);
    },
  );

  it("have no place where Leaflet leaves them out, as at the end of a drag", () => {
    const { map } = inPane("");
    const { dragging } = leafletOf(map);
    if (!dragging) throw new Error("No dragging");
    const container = leafletOf(map).getContainer();
    const event = last(map, "click");
    const moved = vi.spyOn(dragging, "moved").mockReturnValue(true);
    at(container, "click");
    expect(event()).not.toHaveProperty("latlng");
    moved.mockReturnValue(false);
    at(container, "click");
    expect(event()).toHaveProperty("latlng");
  });

  it("have none on a control", () => {
    const { root, map } = inPane("");
    map.insertAdjacentHTML("beforeend", "<leaflet-control><button>Go</button></leaflet-control>");
    const event = last(map, "click");
    at(query(root, ".leaflet-control button", HTMLElement), "click");
    expect(event()).not.toHaveProperty("latlng");
  });

  it("have none on a layer that has the event for itself", () => {
    const { root, map } = markerIn();
    const icon = leafletOf(query(root, "leaflet-marker", MarkerElement)).getElement();
    if (!icon) throw new Error("No icon");
    const event = last(map, "click");
    // The popup of the marker opens, and the map of Leaflet gets no click.
    at(icon, "click");
    expect(event()).not.toHaveProperty("latlng");
  });

  it("have it when a layer has to ask first whether it is there", async () => {
    const { root, map } = inPane(TILES);
    const tiles = query(root, "leaflet-tile-layer", TileLayerElement);
    tiles.hitTest = () => Promise.resolve(undefined);
    tiles.addEventListener("click", () => {});
    const event = last(map, "click");
    const target = leafletOf(tiles).getContainer();
    if (!target) throw new Error("No container");
    at(target, "click", { clientX: 30, clientY: 20 });
    await settle();
    expect(event()).toMatchObject({ containerPoint: { x: 30, y: 20 } });
    expect(event()).toHaveProperty("latlng");
  });

  it("have it also when they come from a shape", () => {
    const { root, map } = inPane(
      `<leaflet-polygon latlngs="[[0, 0], [1, 1], [0, 1]]"></leaflet-polygon>`,
    );
    const path = leafletOf(query(root, "leaflet-polygon", PolygonElement)).getElement();
    if (!path) throw new Error("No path");
    const event = last(map, "click");
    at(path, "click");
    expect(event()).toHaveProperty("latlng");
  });

  it("leave the menu of the browser while nobody listens", () => {
    const { map } = inPane("");
    const container = leafletOf(map).getContainer();
    expect(at(container, "contextmenu").defaultPrevented).toBe(false);
    map.addEventListener("contextmenu", () => {});
    expect(at(container, "contextmenu").defaultPrevented).toBe(true);
  });
});

describe("the events of Leaflet on layers", () => {
  it("are those of a marker that is dragged", () => {
    const { element } = markerIn();
    const types = ["dragstart", "drag", "dragend", "movestart", "move", "moveend"] as const;
    const seen = log(element, ...types);
    const move = last(element, "move");
    const marker = leafletOf(element);
    marker.setLatLng([11, 21]);
    expect(seen).toEqual(["move"]);
    expect(move()).toMatchObject({ latlng: { lat: 11 }, oldLatLng: { lat: 10 }, target: element });
    for (const type of types) marker.fire(type, { latlng: marker.getLatLng() });
    expect(seen).toEqual(["move", ...types]);
  });

  it("do not bubble", () => {
    const { root, map, element } = markerIn();
    const pane = query(root, "leaflet-pane", HTMLElement);
    const seen = [log(pane, "move", "popupopen"), log(map, "move")];
    leafletOf(element).setLatLng([1, 1]).openPopup();
    expect(seen).toEqual([[], []]);
  });

  it("are the opening and closing of its popup and its tooltip", () => {
    const { element, popup } = markerIn();
    const open = last(element, "popupopen");
    const seen = log(element, "popupopen", "popupclose", "tooltipopen", "tooltipclose");
    leafletOf(element).openPopup();
    expect(open()).toMatchObject({ popup: popup().leaflet, target: element });
    leafletOf(element).closePopup();
    leafletOf(element).bindTooltip("Tip").openTooltip();
    leafletOf(element).closeTooltip();
    expect(seen).toEqual(["popupopen", "popupclose", "tooltipopen", "tooltipclose"]);
  });

  it("start with the first tiles, when the element has its layer", () => {
    const { element, show } = upcoming(TILES, "leaflet-tile-layer", TileLayerElement);
    const layers: unknown[] = [];
    element.addEventListener("loading", () => layers.push(element.leaflet));
    const start = last(element, "tileloadstart");
    const ready = log(element, "loading", "leaflet-ready");
    show();
    expect(ready).toEqual(["loading", "leaflet-ready"]);
    expect(layers).toEqual([element.leaflet]);
    expect(layers[0]).toBeInstanceOf(TileLayer);
    expect(start()).toMatchObject({ tile: expect.any(HTMLElement), coords: { z: 2 } });
  });

  it("can change the element, and remove it, also while it is added", async () => {
    const { element, map, show } = upcoming(TILES, "leaflet-tile-layer", TileLayerElement);
    const layers: Layer[] = [];
    map.addEventListener("layeradd", ({ layer }) => layers.push(layer));
    element.addEventListener("loading", () => (element.opacity = 0.5), { once: true });
    show();
    await settle();
    expect(layers).toEqual([element.leaflet]);
    expect(element.leaflet?.options.opacity).toBe(0.5);

    const other = query(mount(TILES), "leaflet-tile-layer", TileLayerElement);
    const ready = log(other, "leaflet-ready");
    other.addEventListener("tileloadstart", () => other.remove());
    map.append(other);
    await settle();
    expect(other.leaflet).toBeUndefined();
    expect(ready).toEqual([]);
    expect(map.querySelectorAll("img")).toHaveLength(
      leafletOf(element).getContainer()?.querySelectorAll("img").length ?? -1,
    );
  });

  it("can move the element to another pane while it is added", async () => {
    const { element, map, show } = upcoming(
      `<leaflet-pane name="a">${TILES}</leaflet-pane><leaflet-pane name="b"></leaflet-pane>`,
      "leaflet-tile-layer",
      TileLayerElement,
    );
    const ready: unknown[] = [];
    element.addEventListener("leaflet-ready", ({ detail }) => ready.push(detail));
    const other = query(map, "[name=b]", HTMLElement);
    element.addEventListener("loading", () => other.append(element), { once: true });
    show();
    await settle();
    expect(ready).toEqual([element.leaflet]);
    expect(element.leaflet?.options.pane).toBe("b");
  });

  it.each(["loading", "load", "tileloadstart", "tileload", "tileerror", "tileunload", "tileabort"])(
    "has %s of tiles",
    (type) => {
      const { root } = inPane(TILES);
      const element = query(root, "leaflet-tile-layer", TileLayerElement);
      const event = last(element, type);
      const layer: { fire(type: string, data: object): unknown } = leafletOf(element);
      layer.fire(type, { coords: 1 });
      expect(event()).toMatchObject({ coords: 1, target: element });
    },
  );

  it("has loading and load of an ArcGIS service", () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const { root } = inPane(
      `<leaflet-arcgis-map-layer url="https://gis.example/rest/services/A/MapServer"></leaflet-arcgis-map-layer>`,
    );
    const element = query(root, "leaflet-arcgis-map-layer", ArcGISMapLayerElement);
    const seen = log(element, "loading", "load");
    leafletOf(element).fire("loading").fire("load");
    expect(seen).toEqual(["loading", "load"]);
    vi.unstubAllGlobals();
  });

  it.each(["load", "error"])("has %s of an image", (type) => {
    const { root } = inPane(
      `<leaflet-image-overlay url="a.png" bounds="0, 0, 1, 1"></leaflet-image-overlay>`,
    );
    const element = query(root, "leaflet-image-overlay", ImageOverlayElement);
    const seen = log(element, type);
    const overlay = leafletOf(element);
    expect(overlay).toBeInstanceOf(ImageOverlay);
    overlay.getElement()?.dispatchEvent(new Event(type));
    expect(seen).toEqual([type]);
  });

  it("go on with another layer, and end with the old one", async () => {
    const { element } = markerIn();
    const seen = log(element, "move");
    const before = leafletOf(element);
    element.alt = "Pin";
    await settle();
    expect(leafletOf(element)).not.toBe(before);
    before.setLatLng([1, 1]);
    expect(seen).toEqual([]);
    leafletOf(element).setLatLng([2, 2]);
    expect(seen).toEqual(["move"]);
  });

  it("have types", () => {
    expectTypeOf(listenToLayers).returns.toBeVoid();
  });
});

describe("a popup or tooltip that is removed when it opens", () => {
  it.each([
    ["leaflet-popup", "popupopen", "open auto-pan='false'"],
    ["leaflet-tooltip", "tooltipopen", "permanent"],
    ["leaflet-tooltip", "tooltipopen", "permanent open"],
  ])("is not there: %s in %s, %s", async (tag, type, attributes) => {
    const { element, map, show } = upcoming(
      `<leaflet-marker latlng="1, 1"><${tag} ${attributes}>Hi</${tag}></leaflet-marker>`,
      "leaflet-marker",
      MarkerElement,
    );
    const overlay = query(element, tag, HTMLElement);
    const seen = log(element, type);
    const ready = log(overlay, "leaflet-ready");
    element.addEventListener(type, () => overlay.remove());
    show();
    await settle();
    expect(seen).toEqual([type]);
    expect(ready).toEqual([]);
    const layers: unknown[] = [];
    leafletOf(map).eachLayer((layer) => layers.push(layer));
    expect(layers).toEqual([element.leaflet]);
  });

  it.each([
    `<leaflet-marker id="to" latlng="2, 2"></leaflet-marker>`,
    `<leaflet-feature-group id="to"><leaflet-marker latlng="2, 2"></leaflet-marker></leaflet-feature-group>`,
  ])("is at its new place when it was moved there: %s", async (place) => {
    const { element, map, show } = upcoming(
      `${place}<leaflet-marker id="from" latlng="1, 1"><leaflet-tooltip permanent open>Hi</leaflet-tooltip></leaflet-marker>`,
      "#from",
      MarkerElement,
    );
    const tooltip = query(element, "leaflet-tooltip", TooltipElement);
    const to = query(map, "#to", HTMLElement);
    element.addEventListener("tooltipopen", () => to.append(tooltip), { once: true });
    show();
    await settle();
    const tooltips: unknown[] = [];
    leafletOf(map).eachLayer((layer) => {
      if (layer instanceof Tooltip) tooltips.push(layer);
    });
    expect(tooltips).toEqual([tooltip.leaflet]);
    expect(tooltip.leaflet?.getLatLng()).toMatchObject({ lat: 2, lng: 2 });
  });
});

describe("the popups of groups", () => {
  it("tell the group too, with its layer", () => {
    const { root } = inPane(
      `<leaflet-feature-group><leaflet-marker latlng="1, 1"></leaflet-marker><leaflet-popup auto-pan="false">Hi</leaflet-popup></leaflet-feature-group>`,
    );
    const group = query(root, "leaflet-feature-group", FeatureGroupElement);
    const marker = query(root, "leaflet-marker", MarkerElement);
    const event = last(group, "popupopen");
    const ofMarker = log(marker, "popupopen");
    expect(leafletOf(group)).toBeInstanceOf(FeatureGroup);
    leafletOf(marker).fire("click", { latlng: [1, 1] }, true);
    expect(event()).toMatchObject({ layer: marker.leaflet, popup: expect.any(Popup) });
    expect(ofMarker).toEqual(["popupopen"]);
    expectTypeOf<
      Parameters<
        Parameters<typeof group.addEventListener<FeatureGroupElement, "popupopen">>[1]
      >[0]["layer"]
    >().toEqualTypeOf<Layer>();
  });

  it("tell GeoJSON of its feature", () => {
    const { root } = inPane(
      `<leaflet-geojson data='{"type": "Feature", "properties": {"name": "A"}, "geometry": {"type": "MultiPoint", "coordinates": [[1, 1], [2, 2]]}}'><leaflet-popup auto-pan="false">Hi</leaflet-popup></leaflet-geojson>`,
    );
    const element = query(root, "leaflet-geojson", GeoJSONElement);
    const event = last(element, "popupopen");
    const [feature] = leafletOf(element).getLayers();
    const [point] = feature instanceof FeatureGroup ? feature.getLayers() : [];
    expect(point).toBeInstanceOf(Marker);
    point?.fire("click", { latlng: [1, 1] }, true);
    expect(event()).toMatchObject({ layer: feature });
  });
});

/** A marker with a popup that says its name. */
const popupOf = (name: string, open = "") =>
  `<leaflet-marker id="${name}" latlng="1, 1"><leaflet-popup ${open} auto-pan="false">${name}</leaflet-popup></leaflet-marker>`;

describe("what stays open while an element replaces its object", () => {
  const popupHtml = `<leaflet-marker latlng="10, 20"><leaflet-popup open auto-pan="false">Hi</leaflet-popup></leaflet-marker>`;

  it.each<[string, (parts: ReturnType<typeof markerIn>) => void]>([
    ["marker", ({ element }) => (element.alt = "Pin")],
    ["popup", ({ popup }) => (popup().closeButton = false)],
    ["map", ({ map }) => (map.worldCopyJump = true)],
  ])("does not close for the page with another %s", async (_what, change) => {
    const parts = markerIn(popupHtml);
    await settle();
    const before = leafletOf(parts.popup());
    const seen = [parts.map, parts.element].map((one) => log(one, "popupopen", "popupclose"));
    change(parts);
    await settle();
    expect(leafletOf(parts.popup())).not.toBe(before);
    expect(leafletOf(parts.popup()).isOpen()).toBe(true);
    expect(seen).toEqual([[], []]);
    leafletOf(parts.element).closePopup();
    expect(seen).toEqual([["popupclose"], ["popupclose"]]);
  });

  it("does not close for the page when its marker moves to another place in the page", async () => {
    const parts = markerIn(popupHtml);
    await settle();
    const before = leafletOf(parts.element);
    const seen = [parts.map, parts.element].map((one) => log(one, "popupopen", "popupclose"));
    parts.root.querySelector("leaflet-pane")?.prepend(parts.element);
    parts.map.prepend(parts.element);
    await settle();
    expect(leafletOf(parts.element)).not.toBe(before);
    expect(leafletOf(parts.popup()).isOpen()).toBe(true);
    expect(seen).toEqual([[], []]);
    parts.element.remove();
    expect(seen).toEqual([["popupclose"], ["popupclose"]]);
  });

  it("tells the map of another popup that opens at the same time", async () => {
    const { root, map } = inPane(popupOf("a", "open") + popupOf("b"));
    await settle();
    const marker = (name: string) => query(root, `#${name}`, MarkerElement);
    const popupIn = (name: string) => query(marker(name), "leaflet-popup", PopupElement).leaflet;
    const seen: unknown[] = [];
    for (const type of ["popupopen", "popupclose"] as const) {
      map.addEventListener(type, ({ popup }) => seen.push([type, popup]));
    }
    const before = popupIn("a");
    map.append(marker("a"));
    query(marker("b"), "leaflet-popup", PopupElement).open = true;
    await settle();
    expect(popupIn("b")?.isOpen()).toBe(true);
    expect(popupIn("a")?.isOpen()).toBe(false);
    expect(seen).toHaveLength(2);
    expect(seen).toContainEqual(["popupopen", popupIn("b")]);
    expect([before, popupIn("a")]).toContain(
      (seen as [string, unknown][]).find(([type]) => type === "popupclose")?.[1],
    );
  });

  it("closes for the page if it does not open again", async () => {
    const { root, map } = inPane(
      `<leaflet-image-overlay url="a.png" bounds="0, 0, 1, 1"><leaflet-popup open auto-pan="false">Hi</leaflet-popup></leaflet-image-overlay>`,
    );
    const element = query(root, "leaflet-image-overlay", ImageOverlayElement);
    await settle();
    const seen = [map, element].map((one) => log(one, "popupopen", "popupclose"));
    element.bounds = undefined;
    await settle();
    expect(element.leaflet).toBeUndefined();
    expect(seen).toEqual([["popupclose"], ["popupclose"]]);
  });

  it("lets the page change the element when its tiles are gone", async () => {
    const { root, map } = inPane(TILES);
    const element = query(root, "leaflet-tile-layer", TileLayerElement);
    const layers: Layer[] = [];
    map.addEventListener("layeradd", ({ layer }) => layers.push(layer));
    const gone = log(element, "tileunload");
    element.addEventListener("tileunload", () => (element.opacity = 0.5));
    element.tileSize = 512;
    await settle();
    expect(gone.length).toBeGreaterThan(0);
    expect(layers).toEqual([element.leaflet]);
    expect(element.leaflet?.options).toMatchObject({ opacity: 0.5, tileSize: 512 });
  });

  it("lets the page change it also when another layer goes with it", async () => {
    const { root, map } = inPane(TILES + TILES.replace("<leaflet-tile-layer", "$& id='other'"));
    const element = query(root, "leaflet-tile-layer", TileLayerElement);
    const other = query(root, "#other", TileLayerElement);
    const layers: Layer[] = [];
    map.addEventListener("layeradd", ({ layer }) => layers.push(layer));
    leafletOf(element).on("remove", () => other.remove());
    other.addEventListener("tileunload", () => (element.opacity = 0.5));
    element.tileSize = 512;
    await settle();
    expect(layers).toEqual([element.leaflet]);
  });
});
