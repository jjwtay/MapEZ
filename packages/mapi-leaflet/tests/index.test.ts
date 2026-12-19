// @vitest-environment jsdom
import type { Mapi } from "@mapez/mapi";
import { Map as LeafletMap, version } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { LeafletMapi, type LeafletMapLike } from "../src/index.js";

describe("LeafletMapi", () => {
  it("implements Mapi", () => {
    expectTypeOf<LeafletMapi>().toExtend<Mapi>();
    expect(new LeafletMapi({ latLngToContainerPoint: () => ({ x: 0, y: 0 }) })).toBeInstanceOf(
      LeafletMapi,
    );
  });

  it("is constructed from a Leaflet map", () => {
    expectTypeOf<LeafletMap>().toExtend<LeafletMapLike>();
    expectTypeOf<ConstructorParameters<typeof LeafletMapi>>().toEqualTypeOf<[LeafletMapLike]>();
  });

  describe("with a stub map", () => {
    it("delegates to map.latLngToContainerPoint and returns a plain point", () => {
      const latLngToContainerPoint = vi.fn<LeafletMapLike["latLngToContainerPoint"]>(() => ({
        x: 12,
        y: 34,
        extra: true,
      }));
      const mapi = new LeafletMapi({ latLngToContainerPoint });

      const point = mapi.latLngAltToContainerPoint({ lat: 1, lng: 2, alt: 3 });

      expect(latLngToContainerPoint).toHaveBeenCalledWith({ lat: 1, lng: 2, alt: 3 });
      expect(point).toStrictEqual({ x: 12, y: 34 });
    });

    it("can be passed around as a detached function", () => {
      const mapi = new LeafletMapi({
        latLngToContainerPoint: ({ lat, lng }) => ({ x: lng, y: lat }),
      });
      const { latLngAltToContainerPoint } = mapi;

      expect(latLngAltToContainerPoint({ lat: 1, lng: 2 })).toStrictEqual({ x: 2, y: 1 });
    });

    it("reads the map's current view on every call", () => {
      let offset = 0;
      const mapi = new LeafletMapi({
        latLngToContainerPoint: ({ lat, lng }) => ({ x: lng + offset, y: lat + offset }),
      });

      expect(mapi.latLngAltToContainerPoint({ lat: 1, lng: 2 })).toStrictEqual({ x: 2, y: 1 });
      offset = 10;
      expect(mapi.latLngAltToContainerPoint({ lat: 1, lng: 2 })).toStrictEqual({ x: 12, y: 11 });
    });
  });

  describe("with a real Leaflet 2 map", () => {
    it("runs against Leaflet 2", () => {
      expect(version).toMatch(/^2\./);
    });

    let map: LeafletMap | undefined;

    afterEach(() => {
      map?.remove();
      map = undefined;
    });

    it("matches Leaflet's own projection", () => {
      const container = document.createElement("div");
      document.body.append(container);
      map = new LeafletMap(container, { center: [0, 0], zoom: 0 });
      const mapi = new LeafletMapi(map);

      for (const latLng of [
        { lat: 0, lng: 0 },
        { lat: 0, lng: 90 },
        { lat: 45, lng: -45, alt: 1000 },
      ]) {
        const expected = map.latLngToContainerPoint(latLng);
        expect(mapi.latLngAltToContainerPoint(latLng)).toStrictEqual({
          x: expected.x,
          y: expected.y,
        });
      }
      expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 90 }).x).toBe(64);
    });
  });
});
