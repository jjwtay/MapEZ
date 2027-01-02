// @vitest-environment jsdom
import type { Layer, LeafletMap } from "leaflet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CircleElement,
  FeatureGroupElement,
  GeoJSONElement,
  ImageOverlayElement,
  LayerElement,
  MapElement,
  MarkerElement,
  PolygonElement,
  PopupElement,
  RectangleElement,
  TileLayerElement,
  TooltipElement,
  VideoOverlayElement,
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

/** A map with the given children. */
function inMap(html: string) {
  const root = mount(`<leaflet-map center="0, 0" zoom="2">${html}</leaflet-map>`);
  const element = query(root, "leaflet-map", MapElement);
  return { root, element, map: leafletOf(element) };
}

const marker = (root: ParentNode, id: string): MarkerElement =>
  query(root, `#${id}`, MarkerElement);

const isOn = (map: LeafletMap, element: { readonly leaflet: Layer | undefined }): boolean =>
  map.hasLayer(leafletOf(element));

/** The ids of the layers that are on a map, in the order of the page. */
const shown = (root: ParentNode): readonly string[] => {
  const map = leafletOf(query(root, "leaflet-map", MapElement));
  return [...root.querySelectorAll("*")].flatMap((one) =>
    one instanceof LayerElement && one.leaflet && map.hasLayer(one.leaflet) ? [one.id] : [],
  );
};

describe("a layer element with `hidden`", () => {
  it("has its layer, which is not on the map until `hidden` is gone", () => {
    const { root, map } = inMap(
      `<leaflet-pane name="p"><leaflet-marker id="a" latlng="1, 2" hidden></leaflet-marker></leaflet-pane>`,
    );
    const a = marker(root, "a");
    const layer = leafletOf(a);
    expect(isOn(map, a)).toBe(false);
    a.hidden = false;
    expect([a.leaflet === layer, isOn(map, a)]).toEqual([true, true]);
    expect(layer.getElement()?.parentElement).toBe(map.getPane("p"));
    a.setAttribute("hidden", "");
    expect([a.leaflet === layer, isOn(map, a)]).toEqual([true, false]);
    a.remove();
    expect(a.leaflet).toBeUndefined();
  });

  it("stays as it is when the layer, the map or the place is another", async () => {
    const { root, element } = inMap(
      `<leaflet-pane name="p"><leaflet-marker id="a" latlng="1, 2" hidden></leaflet-marker>
      <leaflet-marker id="b" latlng="1, 2"></leaflet-marker></leaflet-pane><leaflet-pane name="q"></leaflet-pane>`,
    );
    const a = marker(root, "a");
    const before = leafletOf(a);
    a.alt = "changed";
    await settle();
    expect([a.leaflet === before, shown(root)]).toEqual([false, ["b"]]);
    element.worldCopyJump = true;
    await settle();
    expect(shown(root)).toEqual(["b"]);
    root.querySelector('[name="q"]')?.append(a);
    expect(shown(root)).toEqual(["b"]);
    a.hidden = false;
    expect(shown(root)).toEqual(["b", "a"]);
  });

  it("takes its layers along as a group, and keeps what each of them is", async () => {
    const { root } = inMap(
      `<leaflet-feature-group id="g" hidden><leaflet-marker id="a" latlng="1, 2"></leaflet-marker>
      <leaflet-marker id="b" latlng="1, 2" hidden></leaflet-marker></leaflet-feature-group>`,
    );
    const group = query(root, "#g", FeatureGroupElement);
    expect(shown(root)).toEqual([]);
    group.hidden = false;
    expect(shown(root)).toEqual(["g", "a"]);
    marker(root, "b").hidden = false;
    marker(root, "a").hidden = true;
    expect(shown(root)).toEqual(["g", "b"]);
    group.hidden = true;
    group.hidden = false;
    expect(shown(root)).toEqual(["g", "b"]);
  });

  it("gets its events once in a group after it was hidden, before the group", () => {
    const { root } = inMap(
      `<leaflet-feature-group id="g"><leaflet-marker id="a" latlng="1, 2"></leaflet-marker></leaflet-feature-group>`,
    );
    const log: string[] = [];
    const a = marker(root, "a");
    for (const one of [query(root, "#g", FeatureGroupElement), a]) {
      one.addEventListener("click", () => log.push(one.id));
    }
    a.hidden = true;
    a.hidden = false;
    leafletOf(a)
      .getElement()
      ?.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true }));
    expect(log).toEqual(["a", "g"]);
  });

  it("is not asked what is where", () => {
    const { root, map } = inMap(
      `<leaflet-tile-layer id="t" ${URL} hidden></leaflet-tile-layer><leaflet-tile-layer id="u" ${URL}></leaflet-tile-layer>`,
    );
    const log: string[] = [];
    for (const id of ["t", "u"]) {
      const tiles = query(root, `#${id}`, TileLayerElement);
      tiles.hitTest = () => ({ id });
      tiles.addEventListener("click", () => log.push(id));
    }
    const click = (): void => {
      const at = { bubbles: true, cancelable: true, clientX: 50, clientY: 40 };
      for (const type of ["pointerdown", "pointerup"]) {
        map
          .getContainer()
          .dispatchEvent(new PointerEvent(type, { ...at, pointerType: "mouse", pointerId: 1 }));
      }
      map.getContainer().dispatchEvent(new MouseEvent("click", { ...at, detail: 1 }));
    };
    click();
    query(root, "#t", TileLayerElement).hidden = false;
    query(root, "#u", TileLayerElement).hidden = true;
    click();
    expect(log).toEqual(["u", "t"]);
  });

  it("opens what is `open` in it once it is shown", async () => {
    const { root } = inMap(
      `<leaflet-marker id="a" latlng="1, 2" hidden><leaflet-popup open>text</leaflet-popup></leaflet-marker>
      <leaflet-marker id="b" latlng="3, 4" hidden><leaflet-tooltip permanent>tip</leaflet-tooltip></leaflet-marker>
      <leaflet-feature-group id="g" hidden><leaflet-marker latlng="5, 6"></leaflet-marker>
        <leaflet-tooltip id="shared" permanent>shared</leaflet-tooltip></leaflet-feature-group>`,
    );
    const popup = query(root, "leaflet-popup", PopupElement);
    const tooltip = query(root, "leaflet-tooltip", TooltipElement);
    const sharedTip = query(root, "#shared", TooltipElement);
    const areOpen = () => [popup, tooltip, sharedTip].map(({ leaflet }) => leaflet?.isOpen());
    await settle();
    expect([popup.open, ...areOpen()]).toEqual([true, false, false, false]);
    for (const one of root.querySelectorAll("[hidden]")) one.removeAttribute("hidden");
    await settle();
    expect([popup.open, ...areOpen()]).toEqual([true, true, true, true]);
    marker(root, "a").hidden = true;
    await settle();
    expect([popup.open, popup.leaflet?.isOpen()]).toEqual([undefined, false]);
    marker(root, "a").hidden = false;
    await settle();
    expect(popup.leaflet?.isOpen()).toBe(false);
  });

  it("opens what is `open` once the map has its first view too", async () => {
    const root = mount(
      `<leaflet-map><leaflet-marker latlng="1, 2"><leaflet-popup open>text</leaflet-popup></leaflet-marker></leaflet-map>`,
    );
    const popup = query(root, "leaflet-popup", PopupElement);
    await settle();
    expect(popup.leaflet?.isOpen()).toBe(false);
    leafletOf(query(root, "leaflet-map", MapElement)).setView([0, 0], 2);
    expect(popup.leaflet?.isOpen()).toBe(true);
  });

  it.each(["g", "outer"])("closes a popup that stands alone in a plain group, by %s", (id) => {
    const { root } = inMap(
      `<leaflet-feature-group id="outer"><leaflet-layer-group id="g">
        <leaflet-popup latlng="1, 2" open>alone</leaflet-popup></leaflet-layer-group></leaflet-feature-group>`,
    );
    const popup = query(root, "leaflet-popup", PopupElement);
    expect(popup.leaflet?.isOpen()).toBe(true);
    root.querySelector(`#${id}`)?.setAttribute("hidden", "");
    expect([popup.leaflet, popup.textContent]).toEqual([undefined, "alone"]);
    root.querySelector(`#${id}`)?.removeAttribute("hidden");
    expect(popup.leaflet?.isOpen()).toBe(true);
  });

  it("can have its options changed, which show later", () => {
    const { root } = inMap(
      `<leaflet-tile-layer id="tiles" ${URL} hidden></leaflet-tile-layer>
      <leaflet-image-overlay id="image" url="a.png" bounds="0, 0, 1, 1" hidden></leaflet-image-overlay>
      <leaflet-video-overlay id="video" url="a.webm" bounds="0, 0, 1, 1" hidden></leaflet-video-overlay>
      <leaflet-video-overlay id="own" bounds="0, 0, 1, 1" hidden><video></video></leaflet-video-overlay>
      <leaflet-marker id="marker" latlng="1, 2" hidden></leaflet-marker>
      <leaflet-polygon id="polygon" latlngs="[[0, 0], [0, 1], [1, 1]]" hidden></leaflet-polygon>
      <leaflet-rectangle id="rectangle" bounds="0, 0, 1, 1" hidden></leaflet-rectangle>
      <leaflet-circle id="circle" latlng="1, 2" hidden></leaflet-circle>
      <leaflet-geojson id="geojson" hidden></leaflet-geojson>`,
    );
    const tiles = query(root, "#tiles", TileLayerElement);
    Object.assign(tiles, { url: "https://other.example/{z}/{x}/{y}.png", opacity: 0.5, zIndex: 3 });
    const image = query(root, "#image", ImageOverlayElement);
    Object.assign(image, { url: "b.png", opacity: 0.5, zIndex: 3 });
    image.setAttribute("bounds", "0, 0, 2, 2");
    const videos = ["#video", "#own"].map((id) => query(root, id, VideoOverlayElement));
    for (const video of videos) {
      Object.assign(video, {
        autoplay: false,
        controls: true,
        loop: false,
        muted: true,
        playsInline: true,
        keepAspectRatio: false,
      });
    }
    const pin = marker(root, "marker");
    Object.assign(pin, { latLng: [3, 4], opacity: 0.5, zIndexOffset: 5, rotation: 90 });
    pin.leafletDraggable = true;
    const polygon = query(root, "#polygon", PolygonElement);
    const corners = `[[0, 0], [0, 2], [2, 2]]`;
    polygon.setAttribute("latlngs", corners);
    polygon.color = "red";
    query(root, "#rectangle", RectangleElement).setAttribute("bounds", "0, 0, 2, 2");
    const circle = query(root, "#circle", CircleElement);
    Object.assign(circle, { latLng: [3, 4], radius: 500, color: "red" });
    const geojson = query(root, "#geojson", GeoJSONElement);
    geojson.data = { type: "Feature", properties: {}, geometry: JSON.parse(LINE) };
    geojson.leafletStyle = { color: "red" };
    const before = [tiles, image, pin, polygon, circle, geojson].map(leafletOf<Layer>);

    for (const one of root.querySelectorAll("[hidden]")) one.removeAttribute("hidden");

    expect([tiles, image, pin, polygon, circle, geojson].map(leafletOf<Layer>)).toEqual(before);
    expect(leafletOf(tiles).getContainer()?.style).toMatchObject({ opacity: "0.5", zIndex: "3" });
    const picture = leafletOf(image).getElement();
    expect(picture?.getAttribute("src")).toBe("b.png");
    expect([picture?.style.opacity, picture?.parentElement?.style.zIndex]).toEqual(["0.5", "3"]);
    for (const video of videos) {
      const { autoplay, controls, loop, muted, playsInline, style } = leafletOf(video).getElement();
      expect({ autoplay, controls, loop, muted, playsInline, fit: style.objectFit }).toEqual({
        autoplay: false,
        controls: true,
        loop: false,
        muted: true,
        playsInline: true,
        fit: "fill",
      });
    }
    expect(leafletOf(pin).getLatLng()).toMatchObject({ lat: 3, lng: 4 });
    expect(leafletOf(pin).getElement()?.style.opacity).toBe("0.5");
    expect(leafletOf(pin).dragging?.enabled()).toBe(true);
    expect(leafletOf(polygon).getElement()?.getAttribute("stroke")).toBe("red");
    expect(leafletOf(polygon).getBounds().getNorth()).toBe(2);
    expect(leafletOf(circle).getRadius()).toBe(500);
    const line = leafletOf(geojson).getLayers()[0];
    expect(line?.getElement?.()?.getAttribute("stroke")).toBe("red");
  });
});

const LINE = `{"type": "LineString", "coordinates": [[0, 0], [1, 1]]}`;

const base = (id: string, attributes = "") =>
  `<leaflet-tile-layer id="${id}" ${URL} base-layer ${attributes}></leaflet-tile-layer>`;
const tiles = (root: ParentNode, id: string) => query(root, `#${id}`, TileLayerElement);
const hidden = (root: ParentNode) => [...root.querySelectorAll("[hidden]")].map(({ id }) => id);

describe("base layers", () => {
  it("are shown one at a time, and the first one at first", () => {
    let added = 0;
    const { root, element, map } = inMap("");
    map.on("layeradd", () => {
      added += 1;
    });
    element.insertAdjacentHTML(
      "beforeend",
      `${base("a")}${base("b")}${base("c")}<leaflet-marker id="m" latlng="0, 0"></leaflet-marker>`,
    );
    // The others load no tiles.
    expect(added).toBe(2);
    expect([shown(root), hidden(root)]).toEqual([
      ["a", "m"],
      ["b", "c"],
    ]);
    tiles(root, "c").hidden = false;
    expect([shown(root), hidden(root)]).toEqual([
      ["c", "m"],
      ["a", "b"],
    ]);
    tiles(root, "c").hidden = true;
    expect(shown(root)).toEqual(["m"]);
    tiles(root, "a").hidden = false;
    expect(shown(root)).toEqual(["a", "m"]);
  });

  it("start with the one that is not hidden", () => {
    const { root } = inMap(`${base("a", "hidden")}${base("b")}${base("c")}`);
    expect(shown(root)).toEqual(["b"]);
  });

  it("keep the one that is shown when others come, or when it or the map is replaced", async () => {
    const { root, element } = inMap(`${base("a")}${base("b")}`);
    tiles(root, "b").hidden = false;
    tiles(root, "b").attribution = "changed";
    await settle();
    expect(shown(root)).toEqual(["b"]);
    element.worldCopyJump = true;
    await settle();
    expect(shown(root)).toEqual(["b"]);
    element.insertAdjacentHTML("afterbegin", base("c"));
    await settle();
    expect(shown(root)).toEqual(["b"]);
    tiles(root, "b").remove();
    element.insertAdjacentHTML("beforeend", base("d"));
    expect(shown(root)).toEqual(["d"]);
  });

  it("can become one, or stop to be one", () => {
    const { root } = inMap(
      `${base("a")}<leaflet-tile-layer id="b" ${URL}></leaflet-tile-layer>${base("c")}`,
    );
    const layer = tiles(root, "b").leaflet;
    expect(shown(root)).toEqual(["a", "b"]);
    tiles(root, "b").baseLayer = true;
    expect(shown(root)).toEqual(["a"]);
    tiles(root, "a").baseLayer = false;
    tiles(root, "c").hidden = false;
    expect(shown(root)).toEqual(["a", "c"]);
    expect(tiles(root, "b").leaflet).toBe(layer);
  });
});
