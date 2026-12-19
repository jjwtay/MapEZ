// @vitest-environment jsdom
import { EPSG4326, WMSTileLayer } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { TileLayerElement, WMSTileLayerElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const WMS = "https://wms.example/service";

const setup = (attributes: string) => {
  const { root, map } = inPane(
    `<leaflet-wms-tile-layer url="${WMS}" ${attributes}></leaflet-wms-tile-layer>`,
  );
  return { map, element: query(root, "leaflet-wms-tile-layer", WMSTileLayerElement) };
};

describe("WMSTileLayerElement", () => {
  it("is registered as <leaflet-wms-tile-layer> and extends TileLayerElement", () => {
    expect(WMSTileLayerElement.elementName).toBe("leaflet-wms-tile-layer");
    expect(customElements.get("leaflet-wms-tile-layer")).toBe(WMSTileLayerElement);
    expect(document.createElement("leaflet-wms-tile-layer")).toBeInstanceOf(TileLayerElement);
    expectTypeOf<WMSTileLayerElement["leaflet"]>().toEqualTypeOf<WMSTileLayer | undefined>();
  });

  it("adds a WMSTileLayer with WMS parameters and options", () => {
    const { element } = setup(
      `layers="roads,rivers" styles="plain" format="image/png" transparent version="1.3.0"
       crs="EPSG4326" uppercase opacity="0.8" params='{"TIME": "2024-01-01", "dpi": 96}'`,
    );
    const layer = leafletOf(element);

    expect(layer).toBeInstanceOf(WMSTileLayer);
    expect(layer.wmsParams).toMatchObject({
      layers: "roads,rivers",
      styles: "plain",
      format: "image/png",
      transparent: true,
      version: "1.3.0",
      TIME: "2024-01-01",
      dpi: 96,
    });
    expect(layer.options).toMatchObject({
      crs: EPSG4326,
      uppercase: true,
      opacity: 0.8,
      pane: "p",
    });
  });

  it("updates WMS parameters in place with setParams", () => {
    const { element } = setup(`layers="roads"`);
    const layer = leafletOf(element);
    const setParams = vi.spyOn(layer, "setParams");

    element.setAttribute("layers", "rivers");
    element.transparent = true;

    expect(element.leaflet).toBe(layer);
    expect(setParams).toHaveBeenCalledWith({ layers: "rivers" });
    expect(layer.wmsParams).toMatchObject({ layers: "rivers", transparent: true });
  });

  it("replaces extra parameters, clearing ones no longer given", () => {
    const { element } = setup(`layers="roads" params='{"TIME": "1", "ELEVATION": "5"}'`);
    const layer = leafletOf(element);

    element.params = { TIME: "2" };

    expect(element.leaflet).toBe(layer);
    expect(layer.wmsParams["TIME"]).toBe("2");
    expect(layer.wmsParams["ELEVATION"]).toBeUndefined();
  });

  it("replaces the layer when crs changes", async () => {
    const { element } = setup(`layers="roads"`);
    const before = element.leaflet;

    element.setAttribute("crs", "EPSG4326");
    await settle();

    expect(element.leaflet).not.toBe(before);
    expect(element.leaflet?.options.crs).toBe(EPSG4326);
  });
});
