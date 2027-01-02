// @vitest-environment jsdom
import { type Evented, LatLng, type LatLngExpression, type LeafletMap } from "leaflet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CircleMarkerElement,
  ImageOverlayElement,
  MapElement,
  MarkerElement,
  WMSTileLayerElement,
} from "../src/index.js";
import { inPane, leafletOf, mount, query, settle } from "./helpers.js";

const size = { width: 400, height: 300 };

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.height);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  Object.assign(size, { width: 400, height: 300 });
});

const mapWith = (attributes: string): MapElement =>
  query(mount(`<leaflet-map ${attributes}></leaflet-map>`), "leaflet-map", MapElement);

/** Counts how often a handler runs that sets a value again, and stops one that would not end. */
function counted(leaflet: Evented, type: string, set: () => void): () => number {
  let calls = 0;
  const events: { on(type: string, listener: () => void): unknown } = leaflet;
  events.on(type, () => {
    calls += 1;
    if (calls < 20) set();
  });
  return () => calls;
}

const jump = (map: LeafletMap, center: LatLngExpression, zoom?: number) =>
  map.setView(center, zoom, { animate: false });

/** An element at a place, and its layer. */
const at = (tag: string) => {
  const { root } = inPane(`<${tag} latlng="10, 20"></${tag}>`);
  const element = root.querySelector(tag);
  const layer =
    element instanceof MarkerElement || element instanceof CircleMarkerElement
      ? element.leaflet
      : undefined;
  if (!layer) throw new TypeError(`No ${tag}`);
  return { element: element as MarkerElement | CircleMarkerElement, layer };
};

describe("setting a value that is there already", () => {
  describe("of a map", () => {
    it.each([
      [400, 300],
      [401, 301],
    ])("ends with the center in moveend, on a map of %i x %i", (width, height) => {
      Object.assign(size, { width, height });
      const element = mapWith(`center="51.5, -0.09" zoom="13"`);
      const map = leafletOf(element);
      const calls = counted(map, "moveend", () => (element.center = map.getCenter()));
      map.panBy([33, 21], { animate: false });
      expect(calls()).toBe(1);
      jump(map, [51.50123, -0.08765], 12);
      expect(calls()).toBe(2);
    });

    it("ends with any center, which is often between two pixels", () => {
      Object.assign(size, { width: 401, height: 301 });
      const element = mapWith(`center="51.5, -0.09" zoom="13"`);
      const map = leafletOf(element);
      const calls = counted(map, "moveend", () => (element.center = map.getCenter()));
      for (const step of Array.from({ length: 9 }, (_, index) => index + 1)) {
        const center = new LatLng(51.5 + step * 0.00123, -0.09 + step * 0.00217);
        // Without another zoom, Leaflet moves the map by whole pixels.
        jump(map, center, 10 + (step % 3));
        expect(calls()).toBe(step);
        expect(map.getCenter()).toEqual(center);
      }
    });

    it("ends with a center that is always the same", () => {
      const element = mapWith(`center="51.5, -0.09" zoom="13"`);
      const map = leafletOf(element);
      const calls = counted(map, "moveend", () => (element.center = [51.5, -0.09]));
      map.panBy([33, 21], { animate: false });
      expect(calls()).toBe(2);
      expect(map.getCenter().distanceTo([51.5, -0.09])).toBeLessThan(20);
    });

    it("ends with a center that max-bounds does not allow", () => {
      const element = mapWith(`center="10, 10" zoom="8" max-bounds="9, 9, 11, 11"`);
      const map = leafletOf(element);
      let center: [number, number] = [10.9, 10.9];
      const calls = counted(map, "moveend", () => (element.center = [...center]));
      map.panBy([10, 10], { animate: false });
      expect(calls()).toBe(2);
      expect(map.getCenter().lat).toBeLessThan(10.9);
      // What the map shows now is not what it would show for this one.
      center = [10, 10];
      element.center = [10, 10];
      expect(map.getCenter().distanceTo([10, 10])).toBeLessThan(700);
      expect(calls()).toBe(3);
    });

    it("ends with a zoom between two steps", () => {
      const element = mapWith(`center="0, 0" zoom="5"`);
      const map = leafletOf(element);
      const calls = counted(map, "moveend", () => (element.zoom = 6.3));
      map.panBy([10, 10], { animate: false });
      expect(map.getZoom()).toBe(6);
      expect(calls()).toBe(2);
      element.zoomSnap = 0;
      element.zoom = 6.3;
      expect(map.getZoom()).toBe(6.3);
    });

    it("ends with a zoom that the map does not have", () => {
      const element = mapWith(`center="0, 0" zoom="5" max-zoom="8"`);
      const map = leafletOf(element);
      const calls = counted(map, "moveend", () => (element.zoom = 9.2));
      map.panBy([10, 10], { animate: false });
      expect(map.getZoom()).toBe(8);
      expect(calls()).toBe(2);
      element.maxZoom = 12;
      element.zoom = 9.2;
      expect(map.getZoom()).toBe(9);
    });

    it("still moves it by a pixel, and back to where it was", () => {
      const element = mapWith(`center="0, 0" zoom="5"`);
      const map = leafletOf(element);
      const onePixel = map.unproject(map.project([0, 0]).add([1, 0]));
      element.center = onePixel;
      expect(map.getCenter().lng).toBeCloseTo(onePixel.lng, 6);
      map.panBy([50, 0], { animate: false });
      element.center = onePixel;
      expect(map.getCenter().lng).toBeCloseTo(onePixel.lng, 6);
      element.zoom = 5;
      expect(map.getZoom()).toBe(5);
      map.setZoom(7, { animate: false });
      element.zoom = 5;
      expect(map.getZoom()).toBe(5);
    });
  });

  describe("of a place", () => {
    it.each(["leaflet-marker", "leaflet-circle-marker", "leaflet-circle"])(
      "ends with the latLng of a %s in move",
      (tag) => {
        const { element, layer } = at(tag);
        const calls = counted(layer, "move", () => (element.latLng = layer.getLatLng()));
        layer.setLatLng([11, 21]);
        expect(calls()).toBe(1);
        element.latLng = [11, 21];
        element.setAttribute("latlng", "11, 21");
        expect(calls()).toBe(1);
        element.latLng = [11, 22];
        expect(calls()).toBe(2);
        element.latLng = [11, 22, 5];
        expect(calls()).toBe(3);
        expect(layer.getLatLng()).toEqual(new LatLng(11, 22, 5));
      },
    );

    it("draws a marker where its changed place is", () => {
      const { root } = inPane(`<leaflet-marker latlng="10, 20"></leaflet-marker>`);
      const element = query(root, "leaflet-marker", MarkerElement);
      const marker = leafletOf(element);
      const icon = () => marker.getElement()?.style.transform;
      const before = icon();
      const place = marker.getLatLng();
      place.lat += 10;
      element.latLng = place;
      expect(icon()).not.toBe(before);
    });
  });

  describe("of a layer", () => {
    it("does not ask a WMS again for the same parameters", () => {
      const { root } = inPane(
        `<leaflet-wms-tile-layer url="https://wms.example/" layers="roads" params='{"TIME": "1"}'></leaflet-wms-tile-layer>`,
      );
      const element = query(root, "leaflet-wms-tile-layer", WMSTileLayerElement);
      const layer = leafletOf(element);
      const redraw = vi.spyOn(layer, "redraw");
      element.params = { TIME: "1" };
      element.layers = "roads";
      expect(redraw).not.toHaveBeenCalled();
      element.layers = "rivers";
      element.params = { TIME: "2" };
      expect(redraw).toHaveBeenCalledTimes(2);
      // The layer can have been changed without the element.
      layer.setParams({ layers: "roads" });
      element.layers = "rivers";
      expect(element.leaflet).toBe(layer);
      expect(layer.wmsParams).toMatchObject({ layers: "rivers", TIME: "2" });
    });

    it("does not load an image again that could not be loaded", () => {
      const { root } = inPane(
        `<leaflet-image-overlay url="a.png" bounds="0, 0, 1, 1"></leaflet-image-overlay>`,
      );
      const element = query(root, "leaflet-image-overlay", ImageOverlayElement);
      const overlay = leafletOf(element);
      const setUrl = vi.spyOn(overlay, "setUrl");
      element.url = "b.png";
      element.url = "b.png";
      expect(setUrl.mock.calls).toEqual([["b.png"]]);
    });

    it("keeps it for options that would replace it", async () => {
      const { root } = inPane(
        `<leaflet-wms-tile-layer url="https://wms.example/" bounds="0, 0, 1, 1" uppercase></leaflet-wms-tile-layer>`,
      );
      const element = query(root, "leaflet-wms-tile-layer", WMSTileLayerElement);
      const layer = leafletOf(element);
      element.uppercase = true;
      element.bounds = [
        [0, 0],
        [1, 1],
      ];
      await settle();
      expect(element.leaflet).toBe(layer);
      element.bounds = [
        [0, 0],
        [1, 2],
      ];
      await settle();
      expect(element.leaflet).not.toBe(layer);
    });
  });
});
