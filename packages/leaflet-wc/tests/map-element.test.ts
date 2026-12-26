// @vitest-environment jsdom
import {
  Bounds,
  EPSG3857,
  EPSG4326,
  LatLng,
  Map as LeafletMap,
  Point,
  ProjectedCRS,
  SimpleCRS,
  TileLayer,
  Transformation,
} from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { LeafletElement, MapElement, TileLayerElement } from "../src/index.js";
import { mount, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const mapIn = (root: ParentNode): MapElement => query(root, "leaflet-map", MapElement);

/** Returns the element's Leaflet map, failing the test if there is none. */
function leafletOf(element: MapElement): LeafletMap {
  const map = element.leaflet;
  if (!map) {
    throw new Error("Expected the element to have a Leaflet map");
  }
  return map;
}

const EARTH_RADIUS = 6378137;
const RADIANS = Math.PI / 180;

/** A map around a pole, of the stereographic projection of a sphere. */
function polar(latitude: 90 | -90): typeof ProjectedCRS {
  const side = Math.sign(latitude);
  return class extends ProjectedCRS {
    static override code = `TEST:${latitude}`;
    static override projection = {
      bounds: new Bounds([-4194304, -4194304], [4194304, 4194304]),
      project({ lat, lng }: LatLng): Point {
        const distance = 2 * EARTH_RADIUS * Math.tan(((90 - side * lat) * RADIANS) / 2);
        return new Point(
          distance * Math.sin(lng * RADIANS),
          -side * distance * Math.cos(lng * RADIANS),
        );
      },
      unproject({ x, y }: Point): LatLng {
        const angle = 2 * Math.atan(Math.hypot(x, y) / (2 * EARTH_RADIUS));
        return new LatLng(side * (90 - angle / RADIANS), Math.atan2(x, -side * y) / RADIANS);
      },
    };
    static override transformation = new Transformation(1, 4194304, -1, 4194304);
    static override resolutions = [32768, 16384];
  };
}

/** Where a map is after its CRS changed. */
async function centerAfter(
  from: MapElement["crs"],
  center: readonly [lat: number, lng: number],
  to: MapElement["crs"],
): Promise<readonly [lat: number, lng: number]> {
  const element = document.createElement("leaflet-map") as MapElement;
  element.crs = from;
  element.center = [...center];
  element.zoom = 3;
  document.body.append(element);
  element.crs = to;
  await settle();
  expect(leafletOf(element).getZoom()).toBe(3);
  const { lat, lng } = leafletOf(element).getCenter();
  return [lat, lng];
}

const translate = (text: string): string => text.toUpperCase();

describe("MapElement", () => {
  it("is registered as <leaflet-map> and extends LeafletElement", () => {
    expect(MapElement.elementName).toBe("leaflet-map");
    expect(customElements.get("leaflet-map")).toBe(MapElement);
    expect(document.createElement("leaflet-map")).toBeInstanceOf(LeafletElement);
    expectTypeOf<MapElement["leaflet"]>().toEqualTypeOf<LeafletMap | undefined>();
  });

  it("creates a Leaflet map in a container inside the element when connected", () => {
    const element = mapIn(mount(`<leaflet-map center="51.5, -0.12" zoom="10"></leaflet-map>`));
    const map = leafletOf(element);

    expect(map).toBeInstanceOf(LeafletMap);
    expect(map.getContainer().parentElement).toBe(element);
    expect(map.getCenter().lat).toBeCloseTo(51.5);
    expect(map.getZoom()).toBe(10);
  });

  it("passes attributes to Leaflet as options", () => {
    const element = mapIn(
      mount(
        `<leaflet-map center="[0, 0]" zoom="3" min-zoom="2" max-zoom="12" crs="EPSG:4326"
           dragging="false" double-click-zoom="center" zoom-snap="0.5"></leaflet-map>`,
      ),
    );
    const map = leafletOf(element);

    expect(map.getMinZoom()).toBe(2);
    expect(map.getMaxZoom()).toBe(12);
    expect(map.options.crs).toBe(EPSG4326);
    expect(map.dragging.enabled()).toBe(false);
    expect(map.options.doubleClickZoom).toBe("center");
    expect(map.options.zoomSnap).toBe(0.5);
  });

  it("exposes options as typed properties", () => {
    const element = mapIn(mount(`<leaflet-map zoom="4" crs="EPSG3857"></leaflet-map>`));

    expect(element.zoom).toBe(4);
    expect(element.crs).toBe(EPSG3857);
    expectTypeOf(element.zoom).toEqualTypeOf<number | undefined>();
    expectTypeOf(element.dragging).toEqualTypeOf<boolean | undefined>();
  });

  describe("reactive updates", () => {
    it("moves the existing map when center or zoom change", () => {
      const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));
      const map = leafletOf(element);

      element.setAttribute("center", "10, 20");
      element.zoom = 5;

      expect(element.leaflet).toBe(map);
      expect(map.getCenter().lat).toBeCloseTo(10);
      expect(map.getCenter().lng).toBeCloseTo(20);
      expect(map.getZoom()).toBe(5);
    });

    it("reads center and zoom live from the map", () => {
      const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));

      leafletOf(element).setView([30, 40], 6);

      expect(element.zoom).toBe(6);
      expect(element.center).toMatchObject({ lat: 30, lng: 40 });
    });

    it("sets the view once both center and zoom are known", () => {
      const element = mapIn(mount(`<leaflet-map></leaflet-map>`));

      element.center = [5, 6];
      element.zoom = 7;

      expect(leafletOf(element).getZoom()).toBe(7);
    });

    it("updates zoom limits and max bounds in place", () => {
      const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="5"></leaflet-map>`));
      const map = leafletOf(element);

      element.setAttribute("min-zoom", "3");
      element.setAttribute("max-zoom", "8");
      element.setAttribute("max-bounds", "-10, -10, 10, 10");

      expect(element.leaflet).toBe(map);
      expect(map.getMinZoom()).toBe(3);
      expect(map.getMaxZoom()).toBe(8);
      expect(map.options.maxBounds).toBeDefined();
    });

    it("enables and disables interaction handlers in place", () => {
      const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));
      const map = leafletOf(element);

      element.setAttribute("dragging", "false");
      element.scrollWheelZoom = false;
      element.setAttribute("keyboard", "false");

      expect(element.leaflet).toBe(map);
      expect(map.dragging.enabled()).toBe(false);
      expect(map.scrollWheelZoom.enabled()).toBe(false);
      expect(map.keyboard.enabled()).toBe(false);

      element.dragging = true;
      expect(map.dragging.enabled()).toBe(true);
    });

    it("adds and removes the zoom and attribution controls in place", () => {
      const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));
      const map = leafletOf(element);

      element.setAttribute("zoom-control", "false");
      element.attributionControl = false;

      expect(element.leaflet).toBe(map);
      expect(map.zoomControl).toBeUndefined();
      expect(map.attributionControl).toBeUndefined();

      element.zoomControl = true;
      expect(map.zoomControl).toBeDefined();
    });

    it("writes options Leaflet reads on use straight to the map", () => {
      const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));
      const map = leafletOf(element);

      element.setAttribute("zoom-delta", "0.25");
      element.inertia = false;

      expect(element.leaflet).toBe(map);
      expect(map.options.zoomDelta).toBe(0.25);
      expect(map.options.inertia).toBe(false);
    });

    it("rebuilds the map for options Leaflet only reads at creation, keeping the view and layers", async () => {
      const root = mount(`
        <leaflet-map center="0, 0" zoom="2">
          <leaflet-tile-layer url="https://tiles.example/{z}/{x}/{y}.png"></leaflet-tile-layer>
        </leaflet-map>`);
      const element = mapIn(root);
      const before = leafletOf(element);
      before.setView([10, 10], 4);

      element.setAttribute("crs", "EPSG4326");
      await settle();

      const after = leafletOf(element);
      expect(after).not.toBe(before);
      expect(after.options.crs).toBe(EPSG4326);
      expect(after.getZoom()).toBe(4);
      expect(after.getCenter().lat).toBeCloseTo(10);
      const layer = query(root, "leaflet-tile-layer", TileLayerElement).leaflet;
      expect(layer).toBeInstanceOf(TileLayer);
      expect(layer && after.hasLayer(layer)).toBe(true);
    });

    describe("a center that the new CRS does not have on its map", () => {
      it("becomes the middle of its map", async () => {
        expect((await centerAfter(EPSG3857, [48, 9], polar(90)))[0]).toBeCloseTo(90);
        expect((await centerAfter(polar(90), [80, 9], polar(-90)))[0]).toBeCloseTo(-90);
      });

      it("becomes it from the other pole, which is almost infinitely far away", async () => {
        expect((await centerAfter(polar(90), [90, 0], polar(-90)))[0]).toBeCloseTo(-90);
      });

      it("becomes it from a pole for web mercator, which ends at 85°", async () => {
        const [lat, lng] = await centerAfter(polar(90), [90, 0], EPSG3857);
        expect(lat).toBeCloseTo(0);
        expect(lng).toBeCloseTo(0);
      });

      it("stays when it is on the map", async () => {
        const [lat, lng] = await centerAfter(EPSG3857, [75, 20], polar(90));
        expect(lat).toBeCloseTo(75);
        expect(lng).toBeCloseTo(20);
      });

      it("stays past the 180° line, where the world is repeated", async () => {
        const [lat, lng] = await centerAfter(EPSG3857, [-5, 190], EPSG4326);
        expect(lat).toBeCloseTo(-5);
        expect(lng).toBeCloseTo(190);
      });

      it("stays when the CRS has no end", async () => {
        const [lat, lng] = await centerAfter(EPSG3857, [500, 700], SimpleCRS);
        expect(lat).toBeCloseTo(500);
        expect(lng).toBeCloseTo(700);
      });

      it("stays when another option changes", async () => {
        const element = mapIn(mount(`<leaflet-map center="88, 0" zoom="3"></leaflet-map>`));
        element.fadeAnimation = false;
        await settle();
        expect(leafletOf(element).getCenter().lat).toBeGreaterThan(80);
      });
    });

    it("rebuilds once for several changes in the same task", async () => {
      const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));
      const ready = vi.fn<(event: Event) => void>();
      element.addEventListener("leaflet-ready", ready);

      element.setAttribute("crs", "EPSG4326");
      element.fadeAnimation = false;
      element.setAttribute("zoom-animation", "false");
      await settle();

      expect(ready).toHaveBeenCalledOnce();
    });

    it("rebuilds with Leaflet's default when an attribute is removed", async () => {
      const element = mapIn(
        mount(`<leaflet-map center="0, 0" zoom="2" dragging="false"></leaflet-map>`),
      );

      element.removeAttribute("dragging");
      await settle();

      expect(leafletOf(element).dragging.enabled()).toBe(true);
    });
  });

  it("dispatches leaflet-ready with the map whenever it creates one", () => {
    const ready = vi.fn<(event: Event) => void>();
    const element = document.createElement("leaflet-map");
    element.addEventListener("leaflet-ready", ready);

    document.body.append(element);

    expect(ready).toHaveBeenCalledOnce();
    const [event] = ready.mock.calls[0] ?? [];
    expect(event).toBeInstanceOf(CustomEvent);
    expect(event instanceof CustomEvent && event.detail).toBe(
      element instanceof MapElement && element.leaflet,
    );
  });

  it("removes the map when disconnected and creates a new one when reconnected", () => {
    const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));
    const first = leafletOf(element);

    element.remove();
    expect(element.leaflet).toBeUndefined();
    expect(element.children).toHaveLength(0);

    document.body.append(element);
    expect(element.leaflet).toBeInstanceOf(LeafletMap);
    expect(element.leaflet).not.toBe(first);
  });

  it("keeps its current view when removed and added again", () => {
    const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));
    leafletOf(element).setView([20, 30], 7);

    element.remove();
    document.body.append(element);

    expect(leafletOf(element).getZoom()).toBe(7);
    expect(leafletOf(element).getCenter().lat).toBeCloseTo(20);
  });

  it("keeps properties set before the element was upgraded", () => {
    const detached = document.implementation.createHTMLDocument("");
    const element = detached.createElement("leaflet-map");
    Object.assign(element, { zoom: 9, center: [1, 2] });

    document.body.append(document.adoptNode(element));

    expect(element).toBeInstanceOf(MapElement);
    expect(element instanceof MapElement && element.leaflet?.getZoom()).toBe(9);
  });

  it("ignores invalid attribute values with a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const element = mapIn(mount(`<leaflet-map zoom="lots"></leaflet-map>`));

    expect(element.zoom).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('zoom="lots"'));
  });

  it("maps options that clash with HTMLElement properties to leaflet-prefixed names", async () => {
    const element = mapIn(mount(`<leaflet-map center="0, 0" zoom="2"></leaflet-map>`));

    element.leafletTranslate = translate;
    await settle();

    expect(leafletOf(element).options.translate).toBe(translate);
  });
});
