// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CanvasLayerElement,
  CircleElement,
  type LayerPointerEvent,
  MapElement,
  MarkerElement,
  PopupElement,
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

/** The text of the controls in the corner at the bottom left. */
const shownInCorner = (): string | null | undefined =>
  host.querySelector(".leaflet-bottom.leaflet-left")?.textContent;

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

  it("opens, replaces and removes a popup with a key", async () => {
    await render(popup("one"));
    expect(openPopupText()).toBe("one");
    await render(popup("two"));
    expect(openPopupText()).toBe("two");
    await render();
    expect(host.querySelector("leaflet-popup")).toBeNull();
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
