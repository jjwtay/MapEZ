// @vitest-environment jsdom
import { EPSG4326, Point, WMSTileLayer } from "leaflet";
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

  it("fills in the url with url-values, which are no parameters", () => {
    const { root } = inPane(
      `<leaflet-wms-tile-layer url="https://{host}/{apikey}/wms" url-values='{"host": "wms.example", "apikey": "a"}' layers="roads"></leaflet-wms-tile-layer>`,
    );
    const element = query(root, "leaflet-wms-tile-layer", WMSTileLayerElement);
    const layer = leafletOf(element);
    const address = () => new URL(layer.getTileUrl(Object.assign(new Point(0, 0), { z: 1 })));

    expect(address().href).toMatch(/^https:\/\/wms\.example\/a\/wms\?/);
    expect([...address().searchParams.keys()]).not.toContain("apikey");
    expect([...address().searchParams.keys()]).not.toContain("urlValues");

    element.urlValues = { host: "wms.example", apikey: "b" };
    expect(element.leaflet).toBe(layer);
    expect(address().pathname).toBe("/b/wms");
    expect(address().searchParams.get("layers")).toBe("roads");
  });

  it("adds no layer until each placeholder of the url has a value", () => {
    const { root } = inPane(
      `<leaflet-wms-tile-layer url="https://wms.example/{apikey}" params='{"TIME": "1"}'></leaflet-wms-tile-layer>`,
    );
    const element = query(root, "leaflet-wms-tile-layer", WMSTileLayerElement);

    expect(element.leaflet).toBeUndefined();
    element.setAttribute("url-values", '{"apikey": "a"}');
    expect(leafletOf(element).wmsParams["TIME"]).toBe("1");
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
