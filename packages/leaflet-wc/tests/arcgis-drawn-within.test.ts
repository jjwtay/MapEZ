// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { ArcGISMapLayerElement } from "../src/index.js";
import { TILE_INFO, answers, asked, log, mountLayer, png, useArcGIS } from "./arcgis-server.js";
import { finish, screen, useScreen } from "./screen.js";

const SERVICE = "https://gis.example/arcgis/rest/services/Roads/MapServer";
const DESCRIPTION = { capabilities: "Map,Query,Data", layers: [] };

useArcGIS({
  MapServer: () => DESCRIPTION,
  export: png,
  identify: () => ({ results: [{ layerId: 0, layerName: "Roads", attributes: {} }] }),
});
useScreen();

const setup = async (attributes: string) => {
  const mounted = await mountLayer<ArcGISMapLayerElement>(
    ArcGISMapLayerElement,
    `url="${SERVICE}" ${attributes}`,
    { map: `center="0, 0" zoom="3" fade-animation="false"` },
  );
  // Leaflet remembers taps of earlier tests, until there is a mouse.
  for (const type of ["pointerdown", "pointerup"]) {
    const mouse = new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "mouse" });
    mounted.map.getContainer().dispatchEvent(mouse);
  }
  mounted.layer.addEventListener("click", () => log.push("layer"));
  return mounted;
};

describe("drawn-within of an ArcGIS layer", () => {
  it("asks only where its image has something", async () => {
    const { click } = await setup(`drawn-within="4"`);
    await click();
    expect(log).toEqual(["map"]);
    expect(asked("identify")).toEqual([]);
    screen.ink = () => true;
    await click();
    expect(log).toEqual(["map", "layer"]);
    expect(asked("identify")).toHaveLength(1);
  });

  it("has an image that is fast to read, but only when it is read", async () => {
    await setup(`drawn-within="4"`);
    expect(screen.contexts.map(({ options }) => options)).toEqual([{ willReadFrequently: true }]);
    screen.contexts.length = 0;
    await setup("");
    expect(screen.contexts.map(({ options }) => options)).toEqual([{ willReadFrequently: false }]);
  });

  it("asks only where its tiles have something", async () => {
    answers["MapServer"] = () => ({
      ...DESCRIPTION,
      singleFusedMapCache: true,
      tileInfo: TILE_INFO,
    });
    const { click, pane } = await setup(`drawn-within="4"`);
    const images = [...pane.querySelectorAll("img")];
    expect(images.map(({ crossOrigin }) => crossOrigin)).toEqual(["", "", "", ""]);
    for (const image of images) finish(image);
    await click();
    expect(log).toEqual(["map"]);
    screen.ink = () => true;
    await click();
    expect(log).toEqual(["map", "layer"]);
  });

  it("does not change how tiles load without it", async () => {
    answers["MapServer"] = () => ({
      ...DESCRIPTION,
      singleFusedMapCache: true,
      tileInfo: TILE_INFO,
    });
    const { pane } = await setup("");
    expect([...pane.querySelectorAll("img")].every(({ crossOrigin }) => crossOrigin === null)).toBe(
      true,
    );
  });
});
