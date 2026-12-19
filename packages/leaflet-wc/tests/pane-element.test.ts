// @vitest-environment jsdom
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { MapElement, PaneElement, TileLayerElement } from "../src/index.js";
import { mount, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

const TILES = "https://tiles.example/{z}/{x}/{y}.png";

const zIndexes = (root: ParentNode): string[] =>
  [...root.querySelectorAll("leaflet-pane")].map((pane) =>
    pane instanceof PaneElement ? (pane.leaflet?.style.zIndex ?? "") : "",
  );

describe("PaneElement", () => {
  it("is registered as <leaflet-pane>", () => {
    expect(PaneElement.elementName).toBe("leaflet-pane");
    expect(customElements.get("leaflet-pane")).toBe(PaneElement);
    expectTypeOf<PaneElement["leaflet"]>().toEqualTypeOf<HTMLElement | undefined>();
  });

  it("creates a Leaflet pane with its name in the parent map", () => {
    const root = mount(
      `<leaflet-map center="0, 0" zoom="2"><leaflet-pane name="roads"></leaflet-pane></leaflet-map>`,
    );
    const map = query(root, "leaflet-map", MapElement).leaflet;
    const pane = query(root, "leaflet-pane", PaneElement);

    expect(pane.leaflet).toBeInstanceOf(HTMLElement);
    expect(map?.getPane("roads")).toBe(pane.leaflet);
    expect(pane.paneName).toBe("roads");
  });

  it("generates a unique name when none is given", () => {
    const root = mount(
      `<leaflet-map><leaflet-pane></leaflet-pane><leaflet-pane></leaflet-pane></leaflet-map>`,
    );
    const [first, second] = root.querySelectorAll("leaflet-pane");

    expect(first instanceof PaneElement && first.paneName).toMatch(/^mapez-pane-\d+$/);
    expect(second instanceof PaneElement && second.paneName).not.toBe(
      first instanceof PaneElement && first.paneName,
    );
  });

  describe("z-index", () => {
    it("stacks panes by child order, starting at 400", () => {
      const root = mount(`
        <leaflet-map>
          <leaflet-pane name="a"></leaflet-pane>
          <leaflet-tile-layer url="${TILES}"></leaflet-tile-layer>
          <leaflet-pane name="b"></leaflet-pane>
          <leaflet-pane name="c"></leaflet-pane>
        </leaflet-map>`);

      expect(zIndexes(root)).toStrictEqual(["400", "401", "402"]);
    });

    it("restacks when panes are added, moved or removed", async () => {
      const root = mount(
        `<leaflet-map><leaflet-pane name="a"></leaflet-pane><leaflet-pane name="b"></leaflet-pane></leaflet-map>`,
      );
      const map = query(root, "leaflet-map", MapElement);
      const b = query(root, '[name="b"]', PaneElement);

      const c = document.createElement("leaflet-pane");
      c.setAttribute("name", "c");
      map.prepend(c);
      await settle();
      expect(zIndexes(root)).toStrictEqual(["400", "401", "402"]);
      expect(map.leaflet?.getPane("c")?.style.zIndex).toBe("400");

      map.prepend(b);
      await settle();
      expect(map.leaflet?.getPane("b")?.style.zIndex).toBe("400");

      b.remove();
      await settle();
      expect(map.leaflet?.getPane("c")?.style.zIndex).toBe("400");
      expect(map.leaflet?.getPane("a")?.style.zIndex).toBe("401");
    });
  });

  it("puts its child layers in its pane", () => {
    const root = mount(`
      <leaflet-map center="0, 0" zoom="2">
        <leaflet-pane name="base"><leaflet-tile-layer url="${TILES}"></leaflet-tile-layer></leaflet-pane>
      </leaflet-map>`);
    const pane = query(root, "leaflet-pane", PaneElement);
    const layer = query(root, "leaflet-tile-layer", TileLayerElement).leaflet;

    expect(layer?.options.pane).toBe("base");
    expect(layer?.getContainer()?.parentElement).toBe(pane.leaflet);
  });

  it("removes its Leaflet pane and its layers when removed", () => {
    const root = mount(`
      <leaflet-map center="0, 0" zoom="2">
        <leaflet-pane name="base"><leaflet-tile-layer url="${TILES}"></leaflet-tile-layer></leaflet-pane>
      </leaflet-map>`);
    const map = query(root, "leaflet-map", MapElement).leaflet;
    const pane = query(root, "leaflet-pane", PaneElement);
    const div = pane.leaflet;
    const layer = query(root, "leaflet-tile-layer", TileLayerElement).leaflet;

    pane.remove();

    expect(div?.isConnected).toBe(false);
    expect(pane.leaflet).toBeUndefined();
    expect(layer && map?.hasLayer(layer)).toBe(false);
  });

  it("moves its layers to a new pane when renamed", () => {
    const root = mount(`
      <leaflet-map center="0, 0" zoom="2">
        <leaflet-pane name="old"><leaflet-tile-layer url="${TILES}"></leaflet-tile-layer></leaflet-pane>
      </leaflet-map>`);
    const pane = query(root, "leaflet-pane", PaneElement);
    const oldDiv = pane.leaflet;

    pane.name = "new";

    const layer = query(root, "leaflet-tile-layer", TileLayerElement).leaflet;
    expect(oldDiv?.isConnected).toBe(false);
    expect(pane.getAttribute("name")).toBe("new");
    expect(layer?.options.pane).toBe("new");
    expect(layer?.getContainer()?.parentElement).toBe(pane.leaflet);
  });

  it("uses one of Leaflet's own panes when given its name, without removing it", () => {
    const root = mount(
      `<leaflet-map><leaflet-pane name="overlayPane"></leaflet-pane></leaflet-map>`,
    );
    const map = query(root, "leaflet-map", MapElement).leaflet;
    const pane = query(root, "leaflet-pane", PaneElement);

    expect(pane.leaflet).toBe(map?.getPane("overlayPane"));
    expect(pane.leaflet?.style.zIndex).toBe("400");

    pane.remove();
    expect(map?.getPane("overlayPane")?.isConnected).toBe(true);
  });

  it("creates its pane in a map rebuilt after an option change", async () => {
    const root = mount(
      `<leaflet-map center="0, 0" zoom="2"><leaflet-pane name="p"></leaflet-pane></leaflet-map>`,
    );
    const map = query(root, "leaflet-map", MapElement);

    map.setAttribute("crs", "EPSG4326");
    await settle();

    expect(map.leaflet?.getPane("p")).toBe(query(root, "leaflet-pane", PaneElement).leaflet);
  });

  it("does nothing outside a map", () => {
    const pane = query(
      mount(`<leaflet-pane name="lonely"></leaflet-pane>`),
      "leaflet-pane",
      PaneElement,
    );

    expect(pane.leaflet).toBeUndefined();
  });
});
