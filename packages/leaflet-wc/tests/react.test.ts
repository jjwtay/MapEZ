// @vitest-environment jsdom
import { type Layer, Point } from "leaflet";
import { act, createElement, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CanvasLayerElement,
  CircleElement,
  DivIconElement,
  FeatureGroupElement,
  GeoJSONElement,
  type LayerGroupEvent,
  type LayerPointerEvent,
  LayersControlElement,
  MapElement,
  MarkerElement,
  PopupElement,
  TileLayerElement,
} from "../src/index.js";
import { leafletOf, query } from "./helpers.js";

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const render = async (...children: ReactNode[]): Promise<void> => {
  await act(async () => {
    root.render(createElement("leaflet-map", { center: [51.5, -0.09], zoom: 13 }, ...children));
  });
};

const click = async (element: MarkerElement | CircleElement): Promise<void> => {
  await act(async () => {
    element.leaflet
      ?.getElement()
      ?.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true }));
  });
};

/** A popup that is a new one for each text. */
const popup = (text: string): ReactNode =>
  createElement(
    "leaflet-popup",
    { key: text, latLng: [51.5, -0.09], open: true },
    createElement("code", null, text),
  );

const openPopupText = (): string | null | undefined => {
  const leaflet = leafletOf(query(host, "leaflet-popup", PopupElement));
  return leaflet.isOpen() ? leaflet.getElement()?.querySelector("code")?.textContent : undefined;
};

/** A marker with a key. */
const markerWith = (key: string): ReactNode =>
  createElement("leaflet-marker", { key, latLng: [51.5, -0.09] });

/** A group of markers with these keys. */
const groupWith = (...keys: readonly string[]): ReactNode =>
  createElement("leaflet-feature-group", null, ...keys.map(markerWith));

/** A layers control and markers with these names. */
const controlled = (opacity: number, isHidden: boolean, ...names: readonly string[]): ReactNode => [
  createElement("leaflet-layers-control", {
    key: "control",
    sortLayers: true,
    sortFunction: (_a: Layer, _b: Layer, a: string, b: string) => a.localeCompare(b),
  }),
  ...names.map((name) =>
    createElement("leaflet-marker", {
      key: name,
      latLng: [51.5, -0.09],
      layerName: name,
      opacity,
      ...(name === "c" && { hidden: isHidden }),
    }),
  ),
];

/** The text of the controls in the corner at the bottom left. */
const shownInCorner = (): string | null | undefined =>
  host.querySelector(".leaflet-bottom.leaflet-left")?.textContent;

/** A tile layer with an address, and with values for its placeholders. */
const tiles = (url: string, urlValues?: TileLayerElement["urlValues"]): ReactNode =>
  createElement("leaflet-tile-layer", { url, ...(urlValues && { urlValues }) });

const tileLayer = (): TileLayerElement => query(host, "leaflet-tile-layer", TileLayerElement);

/** A map whose view is in a state, which is a new object each time. */
const View = (): ReactNode => {
  const [view, setView] = useState({ center: [51.5, -0.09] as [number, number], zoom: 13 });
  const onmoveend = ({ target }: Event): void => {
    if (!(target instanceof MapElement)) return;
    const { lat, lng } = leafletOf(target).getCenter();
    setView({ center: [lat, lng], zoom: leafletOf(target).getZoom() });
  };
  return createElement(
    "leaflet-map",
    { ...view, center: [...view.center], onmoveend },
    createElement("output", null, `${view.zoom} ${view.center[0].toFixed(2)}`),
  );
};

/** Says that the tiles are there. */
const load = (): Promise<void> => act(async () => void leafletOf(tileLayer()).fire("load"));

describe("in React 19", () => {
  it("gives a canvas layer its functions, and draws again with new ones", async () => {
    await render(createElement("leaflet-canvas-layer", { draw: () => {}, hitTest: () => 1 }));
    const layer = query(host, "leaflet-canvas-layer", CanvasLayerElement);
    const leaflet = leafletOf(layer);
    const redraw = vi.spyOn(leaflet, "redraw");
    const draw = vi.fn<() => void>();
    await render(createElement("leaflet-canvas-layer", { draw, hitTest: () => 2 }));
    expect(layer.leaflet).toBe(leaflet);
    expect(layer.draw).toBe(draw);
    expect(redraw).toHaveBeenCalled();
  });

  it("waits for a value in the address of tiles, and takes another address with its values", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const address = () => tileLayer().leaflet?.getTileUrl(Object.assign(new Point(1, 2), { z: 3 }));

    await render(tiles("https://a.example/{z}?key={apikey}", { apikey: undefined }));
    expect(tileLayer().leaflet).toBeUndefined();
    await render(tiles("https://a.example/{z}?key={apikey}", { apikey: "k" }));
    expect(address()).toBe("https://a.example/3?key=k");
    await render(tiles("https://b.example/{style}/{z}", { style: "dark" }));
    expect(address()).toBe("https://b.example/dark/3");
    await render(tiles("https://c.example/{z}"));
    expect(address()).toBe("https://c.example/3");
    expect(warn).not.toHaveBeenCalled();
  });

  it("passes props to the elements as properties", async () => {
    await render(createElement("leaflet-circle", { latLng: [51.508, -0.11], radius: 500 }));
    expect(leafletOf(query(host, "leaflet-map", MapElement)).getZoom()).toBe(13);
    expect(leafletOf(query(host, "leaflet-circle", CircleElement)).getRadius()).toBe(500);
  });

  it.each<[string, abstract new (...args: never[]) => MarkerElement | CircleElement]>([
    ["leaflet-marker", MarkerElement],
    ["leaflet-circle", CircleElement],
  ])("calls the current onclick handler of a %s", async (tag, type) => {
    const first = vi.fn<(event: LayerPointerEvent) => void>();
    const second = vi.fn<(event: LayerPointerEvent) => void>();
    const layer = (onclick?: typeof first) =>
      createElement(tag, { latLng: [51.5, -0.09], ...(onclick && { onclick }) });

    await render(layer(first));
    const element = query(host, tag, type);
    await click(element);
    expect(first).toHaveBeenCalledOnce();
    expect(first.mock.calls[0]?.[0].latlng.lat).toBeCloseTo(51.5, 3);

    await render(layer(second));
    await click(element);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();

    await render(layer());
    await click(element);
    expect(second).toHaveBeenCalledOnce();
  });

  it("changes the children of an icon, whose handlers work, and keeps the icon", async () => {
    const onClick = vi.fn<() => void>();
    const badge = (count: number, isNew: boolean): ReactNode =>
      createElement(
        "leaflet-marker",
        { latLng: [51.5, -0.09] },
        createElement(
          "leaflet-div-icon",
          { iconSize: [30, 30], leafletClassName: "badge" },
          isNew && createElement("i", { key: "new" }, "new"),
          createElement("b", { key: "count", onClick }, count),
        ),
      );
    const shown = (): HTMLElement | null | undefined =>
      query(host, "leaflet-marker", MarkerElement).leaflet?.getElement();

    await render(badge(1, true));
    const first = shown();
    const icon = query(host, "leaflet-div-icon", DivIconElement).leaflet;
    expect(first?.textContent).toBe("new1");
    await render(badge(2, false));
    expect(first?.textContent).toBe("2");
    await render(badge(3, true));
    expect(first?.textContent).toBe("new3");
    expect(shown()).toBe(first);
    expect(query(host, "leaflet-div-icon", DivIconElement).leaflet).toBe(icon);
    await act(async () => first?.querySelector("b")?.click());
    expect(onClick).toHaveBeenCalledOnce();

    await render(createElement("leaflet-marker", { latLng: [51.5, -0.09] }));
    expect(shown()).toBeInstanceOf(HTMLImageElement);
    await render();
    expect(host.querySelector("leaflet-marker")).toBeNull();
  });

  it("moves shapes between a canvas and SVG, and removes one with its renderer", async () => {
    const onclick = vi.fn<() => void>();
    const circle = (key: string): ReactNode =>
      createElement("leaflet-circle", { key, latLng: [51.5, -0.09], radius: 50, onclick });
    const drawn = (): readonly string[] =>
      [...host.querySelectorAll(".leaflet-overlay-pane > *")].map(
        ({ localName, children }) => `${localName} ${children[0]?.childElementCount ?? ""}`,
      );
    await render(createElement("leaflet-svg-renderer", { padding: 0.5 }, circle("a"), circle("b")));
    expect(drawn()).toEqual(["svg 2"]);
    await render(createElement("leaflet-svg-renderer", { padding: 0.5 }, circle("b")));
    expect(drawn()).toEqual(["svg 1"]);
    await click(query(host, "leaflet-circle", CircleElement));
    expect(onclick).toHaveBeenCalledOnce();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      new Proxy({}, { get: () => () => {}, set: () => true }) as never,
    );
    await render(createElement("leaflet-canvas-renderer", { tolerance: 5 }, circle("b")));
    expect(drawn()).toEqual(["canvas "]);
    await render();
    expect(drawn()).toEqual([]);
  });

  it("keeps the view in a state, with an object that is new each time", async () => {
    await act(async () => root.render(createElement(View)));
    const map = leafletOf(query(host, "leaflet-map", MapElement));
    const moves = vi.fn<() => void>();
    map.on("moveend", moves);
    await act(async () => void map.setView([40, 10], 9, { animate: false }));
    expect(moves).toHaveBeenCalledOnce();
    expect(host.querySelector("output")?.textContent).toBe("9 40.00");
  });

  it("does not load tiles again when it renders in their load", async () => {
    const layers = new Set<unknown>();
    const loaded = vi.fn<() => void>();
    const Map = (): ReactNode => {
      const [count, setCount] = useState(0);
      return createElement(
        "leaflet-map",
        { center: [0, 0], zoom: 2 },
        createElement("leaflet-tile-layer", {
          url: "https://a.example/{z}",
          bounds: [
            [0, 0],
            [1, 1 + Math.min(count, 1)],
          ],
          subdomains: ["a", "b"],
          "onleaflet-ready": ({ detail }: CustomEvent<unknown>) => layers.add(detail),
          onload: () => {
            loaded();
            setCount((before) => before + 1);
          },
        }),
      );
    };
    await act(async () => root.render(createElement(Map)));
    expect(layers.size).toBe(1);
    await load();
    expect(layers.size).toBe(2);
    await load();
    await load();
    expect(layers.size).toBe(2);
    expect(loaded).toHaveBeenCalledTimes(3);
  });

  it("keeps a popup open whose state follows its events", async () => {
    const closed = vi.fn<() => void>();
    const Pins = ({ names, alt }: { names: readonly string[]; alt: string }): ReactNode => {
      const [open, setOpen] = useState<string>();
      return createElement(
        "leaflet-map",
        { center: [0, 0], zoom: 2 },
        ...names.map((name) =>
          createElement(
            "leaflet-marker",
            {
              key: name,
              id: name,
              alt,
              latLng: [1, 1],
              onpopupopen: () => setOpen(name),
              onpopupclose: () => {
                closed();
                setOpen(undefined);
              },
            },
            createElement("leaflet-popup", { open: open === name, autoPan: false }, name),
          ),
        ),
      );
    };
    const draw = (names: readonly string[], alt: string) =>
      act(async () => root.render(createElement(Pins, { names, alt })));
    await draw(["a", "b"], "Pin");
    const pin = () => leafletOf(query(host, "#a", MarkerElement));
    const openText = (): string | null | undefined => {
      const shown = leafletOf(query(host, "#a leaflet-popup", PopupElement));
      return shown.isOpen()
        ? shown.getElement()?.querySelector(".leaflet-popup-content")?.textContent
        : undefined;
    };
    await act(async () => void pin().openPopup());
    expect(openText()).toBe("a");
    const first = pin();
    await draw(["a", "b"], "Other");
    await draw(["b", "a"], "Other");
    await draw(["c", "a", "b"], "Other");
    expect(pin()).not.toBe(first);
    expect(openText()).toBe("a");
    expect(closed).not.toHaveBeenCalled();
    await act(async () => void pin().closePopup());
    expect(closed).toHaveBeenCalledOnce();
    expect(query(host, "#a leaflet-popup", PopupElement).open).toBeFalsy();
  });

  it("opens, replaces and removes a popup with a key", async () => {
    await render(popup("one"));
    expect(openPopupText()).toBe("one");
    await render(popup("two"));
    expect(openPopupText()).toBe("two");
    await render();
    expect(host.querySelector("leaflet-popup")).toBeNull();
  });

  it("draws GeoJSON with functions, and keeps its popup open when it renders again", async () => {
    const line = {
      type: "Feature",
      properties: { name: "A" },
      geometry: {
        type: "LineString",
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      },
    } as const;
    const each = vi.fn<(feature: unknown, layer: unknown) => void>();
    const onclick = vi.fn<(event: LayerGroupEvent) => void>();
    const layer = (greeting: string): ReactNode =>
      createElement(
        "leaflet-geojson",
        {
          data: line,
          leafletStyle: () => ({ color: "red" }),
          leafletOnEachFeature: each,
          filter: () => true,
          onclick,
        },
        createElement("leaflet-popup", {
          contentOf: ({ feature }: Layer) => `${greeting} ${feature?.properties?.["name"]}`,
        }),
      );
    await render(layer("Hello"));
    const element = query(host, "leaflet-geojson", GeoJSONElement);
    const drawn = leafletOf(element);
    const feature = () => drawn.getLayers()[0];
    expect(each).toHaveBeenCalledWith(line, feature());
    await act(async () => {
      feature()
        ?.getElement?.()
        ?.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(onclick.mock.calls[0]?.[0].layer).toBe(feature());
    const shown = leafletOf(query(host, "leaflet-popup", PopupElement));
    expect(shown.getElement()?.textContent).toContain("Hello A");
    await render(layer("Bye"));
    expect([element.leaflet === drawn, shown.isOpen()]).toEqual([true, true]);
    expect(shown.getElement()?.textContent).toContain("Bye A");
  });

  it("adds and removes layers of a group", async () => {
    await render(groupWith("a"));
    const leaflet = leafletOf(query(host, "leaflet-feature-group", FeatureGroupElement));
    await render(groupWith("b", "a", "c"));
    expect(leaflet.getLayers()).toHaveLength(3);
    await render(groupWith("c"));
    expect(leaflet.getLayers()).toHaveLength(1);
  });

  it("keeps what a user turned off in the layers control, and follows `hidden`", async () => {
    await render(controlled(1, true, "b", "a", "c"));
    const control = leafletOf(query(host, "leaflet-layers-control", LayersControlElement));
    const list = () =>
      [...(control.expand().getContainer()?.querySelectorAll("input") ?? [])].map(
        ({ checked, parentElement }) => [parentElement?.textContent?.trim(), checked],
      );
    expect(list()).toEqual([
      ["a", true],
      ["b", true],
      ["c", false],
    ]);
    control.getContainer()?.querySelector("input")?.click();
    await render(controlled(0.5, false, "b", "a", "c", "d"));
    expect(list()).toEqual([
      ["a", false],
      ["b", true],
      ["c", true],
      ["d", true],
    ]);
  });

  it("adds and removes what is in a control, and hears its events", async () => {
    const onButton = vi.fn<() => void>();
    const onControl = vi.fn<() => void>();
    const control = (...items: readonly string[]): ReactNode =>
      createElement(
        "leaflet-control",
        { position: "bottomleft", onClick: onControl },
        ...items.map((item) => createElement("button", { key: item, onClick: onButton }, item)),
      );
    await render(control("b"));
    expect(shownInCorner()).toBe("b");
    await render(control("a", "b", "c"));
    expect(shownInCorner()).toBe("abc");
    await render(control("c", "a"));
    expect(shownInCorner()).toBe("ca");
    await act(async () => {
      host
        .querySelector(".leaflet-control button")
        ?.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(onButton).toHaveBeenCalledOnce();
    expect(onControl).toHaveBeenCalledOnce();
    await render();
    expect(shownInCorner()).toBe("");
  });
});
