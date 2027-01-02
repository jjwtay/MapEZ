// @vitest-environment jsdom
import { CircleMarker, FeatureGroup, GeoJSON, type Layer, Marker, Path } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  GeoJSONElement,
  LayerElement,
  type LayerGroupEvent,
  MapElement,
  MarkerElement,
  PopupElement,
} from "../src/index.js";
import { inPane, leafletOf, mount, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

type Geometry = { readonly type: string; readonly coordinates: unknown };

const feature = (name: string, geometry: Geometry) =>
  ({ type: "Feature", properties: { name }, geometry }) as const;

const point = (name: string, lng: number, lat: number) =>
  feature(name, { type: "Point", coordinates: [lng, lat] });

const LINE = feature("line", {
  type: "LineString",
  coordinates: [
    [0, 0],
    [10, 10],
  ],
});
const POINTS = feature("points", {
  type: "MultiPoint",
  coordinates: [
    [1, 2],
    [3, 4],
  ],
});

const collection = (...features: readonly unknown[]) =>
  JSON.parse(JSON.stringify({ type: "FeatureCollection", features }));

/** A GeoJSON layer in a pane, or directly in a map. */
function setup(data: unknown, { html = "", attributes = "", isInPane = true } = {}) {
  const tag = `<leaflet-geojson ${attributes}>${html}</leaflet-geojson>`;
  const root = isInPane
    ? inPane(tag).root
    : mount(`<leaflet-map center="0, 0" zoom="2">${tag}</leaflet-map>`);
  const element = query(root, "leaflet-geojson", GeoJSONElement);
  element.data = JSON.parse(JSON.stringify(data));
  const map = leafletOf(query(root, "leaflet-map", MapElement));
  return { root, element, map, leaflet: leafletOf(element) };
}

const namesOf = ({ leaflet }: GeoJSONElement): unknown[] =>
  leaflet?.getLayers().map((layer) => layer.feature?.properties?.["name"]) ?? [];

const layerOf = ({ leaflet }: GeoJSONElement, name: string): Layer => {
  const found = leaflet?.getLayers().find((one) => one.feature?.properties?.["name"] === name);
  if (!found) throw new Error(`Expected a layer for ${name}`);
  return found;
};

const click = (layer: Layer | undefined): void => {
  layer
    ?.getElement?.()
    ?.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true }));
};

/** The color and weight of the line. */
const styleOf = (element: GeoJSONElement) => {
  const layer = layerOf(element, "line");
  if (!(layer instanceof Path)) throw new Error("Expected a path");
  const { color, weight } = layer.options;
  return [color, weight];
};

describe("<leaflet-geojson>", () => {
  it("is a layer element with the types of Leaflet", () => {
    expect(GeoJSONElement.elementName).toBe("leaflet-geojson");
    expect(customElements.get("leaflet-geojson")).toBe(GeoJSONElement);
    expect(document.createElement("leaflet-geojson")).toBeInstanceOf(LayerElement);
    expectTypeOf<GeoJSONElement["leaflet"]>().toEqualTypeOf<GeoJSON | undefined>();
    expectTypeOf<GeoJSONElement["data"]>().toEqualTypeOf<
      ConstructorParameters<typeof GeoJSON>[0]
    >();
  });

  it("draws features on the map", () => {
    const { element, leaflet, map } = setup(collection(point("a", 20, 10), LINE, POINTS));
    expect(leaflet).toBeInstanceOf(GeoJSON);
    expect(namesOf(element)).toEqual(["a", "line", "points"]);
    const a = layerOf(element, "a");
    expect(a instanceof Marker && a.getLatLng()).toMatchObject({ lat: 10, lng: 20 });
    expect(map.hasLayer(a)).toBe(true);
    expect(leaflet.getBounds().toBBoxString()).toBe("0,0,20,10");
  });

  it("takes JSON as an attribute, and ignores what is none", () => {
    const { element, leaflet } = setup(collection(LINE));
    element.setAttribute("data", JSON.stringify([point("a", 1, 2), LINE]));
    expect(element.leaflet).toBe(leaflet);
    expect(namesOf(element)).toEqual(["a", "line"]);
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    for (const bad of ["{", "5", `{"type":"Nothing"}`, `[{"type":"Point"},7]`, "null"]) {
      element.setAttribute("data", bad);
      expect(namesOf(element)).toEqual([]);
    }
    expect(warn).toHaveBeenCalledTimes(5);
  });

  it("replaces the features at once with new data, and keeps the layer", () => {
    const { element, leaflet, map } = setup(collection(point("a", 20, 10), LINE));
    const old = layerOf(element, "a");
    element.data = collection(point("b", 1, 1));
    expect(element.leaflet).toBe(leaflet);
    expect(namesOf(element)).toEqual(["b"]);
    expect(map.hasLayer(old)).toBe(false);
    element.data = undefined;
    expect([element.leaflet === leaflet, namesOf(element)]).toEqual([true, []]);
  });

  it("is there without data", () => {
    const { element } = setup(null);
    expect(leafletOf(element).getLayers()).toEqual([]);
  });

  describe("its style", () => {
    it("is an object, JSON or a function, and changes in place", () => {
      const { element } = setup(collection(LINE, point("a", 0, 0)), {
        attributes: `leaflet-style='{"color": "red", "weight": 7}'`,
      });
      const line = layerOf(element, "line");
      expect(styleOf(element)).toEqual(["red", 7]);
      // All of the old style is gone, and not only what the new one has too.
      element.leafletStyle = { color: "blue" };
      expect(styleOf(element)).toEqual(["blue", 3]);
      element.leafletStyle = ({ properties }) => ({ color: properties.name });
      expect(styleOf(element)).toEqual(["line", 3]);
      element.leafletStyle = undefined;
      expect(styleOf(element)).toEqual(["#3388ff", 3]);
      expect(layerOf(element, "line")).toBe(line);
    });

    it("is there for new data, and for `resetStyle`", () => {
      const { element, leaflet } = setup(collection());
      element.leafletStyle = { color: "red" };
      element.data = collection(LINE);
      leaflet.setStyle({ color: "green" });
      leaflet.resetStyle();
      expect(styleOf(element)).toEqual(["red", 3]);
    });

    it("warns of an attribute that is no object", () => {
      const warn = vi.spyOn(console, "warn").mockReturnValue();
      const { element } = setup(collection(LINE), { attributes: `leaflet-style="red"` });
      expect(warn).toHaveBeenCalledOnce();
      expect(styleOf(element)).toEqual(["#3388ff", 3]);
    });
  });

  it("reads the features again with other functions, once, and keeps the layer", async () => {
    const { element, leaflet } = setup(collection(point("a", 20, 10), point("b", 1, 2), LINE));
    const seen: string[] = [];
    element.filter = ({ properties }) => properties.name !== "b";
    element.pointToLayer = (_, latlng) => new CircleMarker(latlng, { radius: 4 });
    element.coordsToLatLng = ([x = 0, y = 0]) => GeoJSON.coordsToLatLng([x + 1, y]);
    element.leafletOnEachFeature = ({ properties }, layer) => {
      seen.push(properties.name);
      layer.options.attribution = "Mine";
    };
    await settle();
    expect(element.leaflet).toBe(leaflet);
    expect(seen).toEqual(["a", "line"]);
    const a = layerOf(element, "a");
    expect(a instanceof CircleMarker && a.getLatLng()).toMatchObject({ lat: 10, lng: 21 });
    element.filter = undefined;
    element.pointToLayer = undefined;
    await settle();
    expect(namesOf(element)).toEqual(["a", "b", "line"]);
    expect(layerOf(element, "b")).toBeInstanceOf(Marker);
  });

  it("does not read the features twice when new data comes with a function", async () => {
    const { element } = setup(collection(LINE));
    const each = vi.fn<() => void>();
    element.leafletOnEachFeature = each;
    element.data = collection(LINE);
    expect(each).toHaveBeenCalledOnce();
    await settle();
    expect(each).toHaveBeenCalledOnce();
  });

  it("has an attribute for markers that inherit its options", async () => {
    const { element } = setup(collection(point("a", 0, 0)), { attributes: `interactive="false"` });
    expect(layerOf(element, "a").options).toMatchObject({ interactive: true });
    element.setAttribute("markers-inherit-options", "");
    await settle();
    expect(layerOf(element, "a").options).toMatchObject({ interactive: false });
  });

  it.each([true, false])("puts all features in its pane, if it has one: %s", async (isInPane) => {
    const { element } = setup(collection(point("a", 20, 10), LINE, POINTS), { isInPane });
    const panes = () => {
      const points = layerOf(element, "points");
      const inner = points instanceof FeatureGroup ? points.getLayers() : [];
      return [layerOf(element, "a"), layerOf(element, "line"), ...inner].map(
        ({ options }) => options.pane,
      );
    };
    const marker = isInPane ? "p" : "markerPane";
    expect(panes()).toEqual([marker, isInPane ? "p" : "overlayPane", marker, marker]);
    element.pointToLayer = ({ properties }, latlng) =>
      new CircleMarker(latlng, properties.name === "a" ? { pane: "tooltipPane" } : {});
    await settle();
    const circle = isInPane ? "p" : "overlayPane";
    expect(panes()).toEqual(["tooltipPane", circle, circle, circle]);
    element.leaflet?.resetStyle();
    expect(panes()).toEqual(["tooltipPane", circle, circle, circle]);
  });

  it("gets the events of its features, with the layer that has the feature", () => {
    const { element } = setup(collection(point("a", 20, 10), POINTS, LINE));
    const seen: LayerGroupEvent[] = [];
    element.addEventListener("click", (event) => seen.push(event));
    click(layerOf(element, "a"));
    const points = layerOf(element, "points");
    click(points instanceof FeatureGroup ? points.getLayers()[1] : undefined);
    click(layerOf(element, "line"));
    expect(seen.map(({ layer }) => layer.feature?.properties?.["name"])).toEqual([
      "a",
      "points",
      "line",
    ]);
    expect(seen[1]?.latlng).toMatchObject({ lat: 4, lng: 3 });
  });

  it("has a popup with the content of the feature, also of several points", async () => {
    const { root, element } = setup(collection(point("a", 20, 10), POINTS), {
      html: "<leaflet-popup></leaflet-popup>",
    });
    const popup = query(root, "leaflet-popup", PopupElement);
    popup.contentOf = ({ feature: one }) => one?.properties?.["name"];
    const text = () =>
      popup.leaflet?.getElement()?.querySelector(".leaflet-popup-content")?.textContent;
    click(layerOf(element, "a"));
    expect(text()).toBe("a");
    const points = layerOf(element, "points");
    click(points instanceof FeatureGroup ? points.getLayers()[0] : undefined);
    expect(text()).toBe("points");
    expect(leafletOf(popup).getLatLng()).toMatchObject({ lat: 2, lng: 1 });
    // A component of React that renders again has new functions, and its popup stays open.
    await settle();
    element.filter = () => true;
    popup.contentOf = ({ feature: one }) => `The ${one?.properties?.["name"]}`;
    await settle();
    expect([text(), popup.open]).toEqual(["The points", true]);
  });

  it("is for data, and not for other layers", () => {
    const { root, element } = setup(collection(LINE), {
      html: `<leaflet-marker latlng="0, 0"></leaflet-marker>`,
    });
    expect(query(root, "leaflet-marker", MarkerElement).leaflet).toBeUndefined();
    expect(namesOf(element)).toEqual(["line"]);
  });

  it("can be in a group", () => {
    const { root } = inPane(
      `<leaflet-feature-group><leaflet-geojson data='${JSON.stringify(LINE)}'></leaflet-geojson>
      </leaflet-feature-group>`,
    );
    const element = query(root, "leaflet-geojson", GeoJSONElement);
    const seen: Layer[] = [];
    root.querySelector("leaflet-feature-group")?.addEventListener("click", ({ layer }) => {
      seen.push(layer);
    });
    click(layerOf(element, "line"));
    expect(seen).toEqual([element.leaflet]);
  });
});
