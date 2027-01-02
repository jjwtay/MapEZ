// @vitest-environment jsdom
import type * as Cesium from "cesium";
import { act, createElement, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LayerHitEvent } from "../src/index.js";
import { click } from "./events.js";
import { widgets } from "./fake-widget.js";
import { urlsOf } from "./helpers.js";

vi.mock("cesium", async (original) => {
  const { FakeWidget: CesiumWidget } = await import("./fake-widget.js");
  return { ...(await original<typeof Cesium>()), CesiumWidget };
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

describe("in React 19", () => {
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
