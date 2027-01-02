// @vitest-environment jsdom
import type * as Cesium from "cesium";
import { Cartesian2 } from "cesium";
import { act, createElement, type ReactNode, StrictMode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LayerHitEvent } from "../src/index.js";
import { click } from "./events.js";
import { widgets } from "./fake-widget.js";
import { urlsOf } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  class PinBuilder {
    fromColor = (): HTMLCanvasElement => document.createElement("canvas");
  }
  return { ...(await original<typeof Cesium>()), CesiumWidget, PinBuilder };
});

let root: Root;

beforeEach(() => {
  widgets.length = 0;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const ready: unknown[] = [];
const hits: unknown[] = [];

const render = (height: number, ...urls: readonly string[]) =>
  act(async () => {
    root.render(
      createElement(
        StrictMode,
        null,
        createElement(
          "cesium-map",
          {
            position: [46.8, 8.2],
            height,
            "oncesium-ready": ({
              target,
              currentTarget,
              detail,
            }: CustomEvent<Cesium.CesiumWidget>) => {
              if (target === currentTarget) ready.push(detail);
            },
          },
          ...urls.map((url) =>
            createElement("cesium-tile-layer", {
              key: url,
              url,
              maxZoom: 9,
              hitTest: () => `${url} ${height}`,
              onclick: ({ hit }: LayerHitEvent) => hits.push(hit),
            }),
          ),
        ),
      ),
    );
  });

/** A marker with a popup that counts the clicks on its button, and can lose a part of its content. */
function Town({ name }: { readonly name: string | undefined }): ReactNode {
  const [count, setCount] = useState(0);
  const [isOpen, setOpen] = useState(true);
  const button = createElement("button", { onClick: () => setCount(count + 1) }, `${count}`);
  return createElement(
    "cesium-map",
    { position: [46.8, 8.2], title: isOpen ? "open" : "closed" },
    createElement(
      "cesium-marker",
      { latLng: [46.9, 7.4], color: "red" },
      createElement(
        "cesium-popup",
        { open: isOpen, closeOnClick: true, onpopupclose: () => setOpen(false) },
        name === undefined ? null : createElement("b", null, name),
        button,
      ),
    ),
  );
}

const showTown = (name?: string) =>
  act(async () => root.render(createElement(StrictMode, null, createElement(Town, { name }))));

describe("in React 19", () => {
  it("shows what React has in a popup, with its events", async () => {
    await showTown("Bern");
    const [widget] = widgets;
    if (!widget) throw new Error("Expected a globe");
    widget.lookAt(46.8, 8.2);
    widget.scene.cartesianToCanvasCoordinates.mockReturnValue(new Cartesian2(1, 1));
    const shown = () => widget.element.querySelector(".cesium-wc-popup")?.textContent;
    expect(shown()).toBe("Bern0");
    await act(async () => widget.element.querySelector("button")?.click());
    expect(shown()).toBe("Bern1");
    await showTown();
    expect(shown()).toBe("1");
    await showTown("Thun");
    expect(shown()).toBe("Thun1");
    await act(async () => click(widget.canvas));
    expect(shown()).toBeUndefined();
    expect(document.querySelector("cesium-map")?.title).toBe("closed");
    await act(async () => root.render(null));
    expect(widget.isDestroyed()).toBe(true);
  });

  it("has one globe, which follows the props and the order of the children", async () => {
    await render(3000, "a", "b", "c");
    const [widget] = widgets;
    if (!widget) throw new Error("Expected a globe");
    expect(ready).toEqual([widget]);
    expect(urlsOf(widget)).toEqual(["a", "b", "c"]);
    widget.lookAt(46.8, 8.2);
    click(widget.canvas);
    await render(5000, "c", "a", "d");
    expect(widgets).toHaveLength(1);
    expect(urlsOf(widget)).toEqual(["c", "a", "d"]);
    expect(Math.round(widget.camera.positionCartographic.height)).toBe(5000);
    click(widget.canvas);
    expect(hits).toEqual(["c 3000", "d 5000"]);
    await act(async () => root.render(null));
    expect(widget.isDestroyed()).toBe(true);
  });
});
