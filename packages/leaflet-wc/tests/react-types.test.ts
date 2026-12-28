import type { LatLngExpression, Map as LeafletMap, Marker } from "leaflet";
import type { JSX, Ref } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type { LayerPointerEvent, MarkerElement } from "../src/index.js";
import type { LeafletElements } from "../src/react.js";

type Tags = JSX.IntrinsicElements;

describe("the types of the tags in React", () => {
  it("has every element", () => {
    expectTypeOf<Extract<keyof Tags, `leaflet-${string}`>>().toEqualTypeOf<
      | "leaflet-map"
      | "leaflet-pane"
      | "leaflet-tile-layer"
      | "leaflet-wms-tile-layer"
      | "leaflet-wms-worker-layer"
      | "leaflet-image-overlay"
      | "leaflet-video-overlay"
      | "leaflet-svg-overlay"
      | "leaflet-marker"
      | "leaflet-polyline"
      | "leaflet-polygon"
      | "leaflet-rectangle"
      | "leaflet-circle-marker"
      | "leaflet-circle"
      | "leaflet-popup"
      | "leaflet-tooltip"
    >();
    expectTypeOf<Tags["leaflet-map"]>().toEqualTypeOf<LeafletElements["leaflet-map"]>();
  });

  it("takes options as properties, all optional", () => {
    expectTypeOf<{}>().toExtend<Tags["leaflet-marker"]>();
    expectTypeOf<Tags["leaflet-marker"]["latLng"]>().toEqualTypeOf<LatLngExpression | undefined>();
    expectTypeOf<Tags["leaflet-map"]["zoom"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Tags["leaflet-pane"]["name"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<{ center: string }>().not.toExtend<Tags["leaflet-map"]>();
    expectTypeOf<{ radius: string }>().not.toExtend<Tags["leaflet-circle"]>();
  });

  it("takes what React gives every tag", () => {
    expectTypeOf<Tags["leaflet-marker"]["ref"]>().toEqualTypeOf<Ref<MarkerElement> | undefined>();
    expectTypeOf<Tags["leaflet-map"]>().toHaveProperty("key");
    expectTypeOf<Tags["leaflet-map"]>().toHaveProperty("style");
    expectTypeOf<Tags["leaflet-map"]>().toHaveProperty("children");
    expectTypeOf<Tags["leaflet-map"]>().toHaveProperty("onClick");
  });

  it("leaves out what is not an option", () => {
    expectTypeOf<Tags["leaflet-map"]>().not.toHaveProperty("leaflet");
    expectTypeOf<Tags["leaflet-map"]>().not.toHaveProperty("connectedCallback");
    expectTypeOf<Tags["leaflet-map"]>().not.toHaveProperty("setOption");
    expectTypeOf<Tags["leaflet-pane"]>().not.toHaveProperty("paneName");
  });

  it("types the events of layers", () => {
    type Handler<E> = ((event: E) => void) | undefined;
    expectTypeOf<Tags["leaflet-circle"]["onclick"]>().toEqualTypeOf<Handler<LayerPointerEvent>>();
    expectTypeOf<Tags["leaflet-marker"]["onpointerover"]>().toEqualTypeOf<
      Handler<LayerPointerEvent>
    >();
    expectTypeOf<Tags["leaflet-marker"]["onkeydown"]>().toEqualTypeOf<Handler<KeyboardEvent>>();
    expectTypeOf<Tags["leaflet-popup"]>().not.toHaveProperty("onclick");
  });

  it("types leaflet-ready with the element's Leaflet object", () => {
    expectTypeOf<Tags["leaflet-marker"]>()
      .toHaveProperty("onleaflet-ready")
      .toEqualTypeOf<((event: CustomEvent<Marker>) => void) | undefined>();
    expectTypeOf<Tags["leaflet-map"]>()
      .toHaveProperty("onleaflet-ready")
      .toEqualTypeOf<((event: CustomEvent<LeafletMap>) => void) | undefined>();
    expectTypeOf<Tags["leaflet-pane"]>().not.toHaveProperty("onleaflet-ready");
  });

  it("rejects React's own handlers on layers, which never run", () => {
    expectTypeOf<Tags["leaflet-marker"]>().not.toHaveProperty("onClick");
    expectTypeOf<Tags["leaflet-circle"]>().not.toHaveProperty("onPointerOver");
    expectTypeOf<Tags["leaflet-marker"]>().toHaveProperty("children");
  });
});
