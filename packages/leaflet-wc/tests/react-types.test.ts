import type { LatLng, LatLngExpression, Layer, Map as LeafletMap, Marker, Popup } from "leaflet";
import type { JSX, Ref } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type {
  CanvasLayerElement,
  DivIconElement,
  GeoJSONElement,
  IconElement,
  LayerGroupEvent,
  LayerHitEvent,
  CanvasLayerView,
  LayerPointerEvent,
  LayersControlElement,
  LayerFeature,
  LoginNeeded,
  MapPointerEvent,
  MarkerElement,
  PopupElement,
} from "../src/index.js";
import type { LeafletElementProps, LeafletElements } from "../src/react.js";

type Tags = JSX.IntrinsicElements;

describe("the types of the tags in React", () => {
  it("has every element", () => {
    expectTypeOf<Extract<keyof Tags, `leaflet-${string}`>>().toEqualTypeOf<
      | "leaflet-map"
      | "leaflet-pane"
      | "leaflet-tile-layer"
      | "leaflet-wms-tile-layer"
      | "leaflet-wms-worker-layer"
      | "leaflet-wmts-tile-layer"
      | "leaflet-wmts-worker-layer"
      | "leaflet-arcgis-feature-layer"
      | "leaflet-arcgis-image-layer"
      | "leaflet-arcgis-map-layer"
      | "leaflet-canvas-layer"
      | "leaflet-image-overlay"
      | "leaflet-video-overlay"
      | "leaflet-svg-overlay"
      | "leaflet-marker"
      | "leaflet-icon"
      | "leaflet-default-icon"
      | "leaflet-div-icon"
      | "leaflet-polyline"
      | "leaflet-polygon"
      | "leaflet-rectangle"
      | "leaflet-circle-marker"
      | "leaflet-circle"
      | "leaflet-canvas-renderer"
      | "leaflet-svg-renderer"
      | "leaflet-layer-group"
      | "leaflet-feature-group"
      | "leaflet-geojson"
      | "leaflet-control"
      | "leaflet-scale-control"
      | "leaflet-zoom-control"
      | "leaflet-attribution-control"
      | "leaflet-fullscreen-control"
      | "leaflet-layers-control"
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

  it("takes the options of controls, and what React gives every tag", () => {
    expectTypeOf<Tags["leaflet-scale-control"]["maxWidth"]>().toEqualTypeOf<number | undefined>();
    type Credit = Tags["leaflet-attribution-control"];
    expectTypeOf<Credit["leafletPrefix"]>().toEqualTypeOf<string | false | undefined>();
    expectTypeOf<{ position: "middle" }>().not.toExtend<Tags["leaflet-control"]>();
    expectTypeOf<Tags["leaflet-control"]>().toHaveProperty("children");
    expectTypeOf<Tags["leaflet-control"]>().toHaveProperty("onClick");
    expectTypeOf<Tags["leaflet-control"]>().toHaveProperty("onleaflet-ready");
  });

  it("takes the options of groups and GeoJSON, and their events", () => {
    type Handler = ((event: LayerGroupEvent) => void) | undefined;
    expectTypeOf<Tags["leaflet-feature-group"]["onclick"]>().toEqualTypeOf<Handler>();
    expectTypeOf<Tags["leaflet-geojson"]["onclick"]>().toEqualTypeOf<Handler>();
    expectTypeOf<Tags["leaflet-layer-group"]>().toHaveProperty("children");
    expectTypeOf<Tags["leaflet-layer-group"]>().toHaveProperty("onleaflet-login-needed");
    expectTypeOf<Tags["leaflet-geojson"]["data"]>().toEqualTypeOf<GeoJSONElement["data"]>();
    expectTypeOf<Tags["leaflet-geojson"]>().toHaveProperty("leafletOnEachFeature");
    expectTypeOf<Tags["leaflet-popup"]["contentOf"]>().toEqualTypeOf<PopupElement["contentOf"]>();
  });

  it("takes what the layers control knows of a layer", () => {
    expectTypeOf<Tags["leaflet-geojson"]["layerName"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<Tags["leaflet-tile-layer"]["baseLayer"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<Tags["leaflet-marker"]["hidden"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<Tags["leaflet-layers-control"]["sortFunction"]>().toEqualTypeOf<
      LayersControlElement["sortFunction"]
    >();
    expectTypeOf<Tags["leaflet-layers-control"]["leafletTitle"]>().toEqualTypeOf<
      string | undefined
    >();
  });

  it("takes the options of icons, and the children of an icon with HTML", () => {
    expectTypeOf<Tags["leaflet-div-icon"]["iconSize"]>().toEqualTypeOf<
      DivIconElement["iconSize"]
    >();
    expectTypeOf<Tags["leaflet-div-icon"]>().toHaveProperty("children");
    expectTypeOf<Tags["leaflet-default-icon"]["color"]>().toEqualTypeOf<
      string | null | undefined
    >();
    expectTypeOf<Tags["leaflet-icon"]["iconUrl"]>().toEqualTypeOf<IconElement["iconUrl"]>();
    expectTypeOf<Tags["leaflet-icon"]>().toHaveProperty("onleaflet-ready");
  });

  it("takes the options of renderers, and the shapes in them", () => {
    expectTypeOf<Tags["leaflet-canvas-renderer"]["tolerance"]>().toEqualTypeOf<
      number | undefined
    >();
    expectTypeOf<Tags["leaflet-svg-renderer"]["padding"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Tags["leaflet-svg-renderer"]>().not.toHaveProperty("tolerance");
    expectTypeOf<Tags["leaflet-canvas-renderer"]>().toHaveProperty("children");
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

  it("types the events of Leaflet, and has them only where they are", () => {
    type EventOf<Tag extends keyof LeafletElements, Name extends string> =
      LeafletElements[Tag] extends Partial<Record<Name, infer H>>
        ? Parameters<Extract<H, (event: never) => void>>[0]
        : never;
    expectTypeOf<EventOf<"leaflet-map", "onpopupopen">["popup"]>().toEqualTypeOf<Popup>();
    expectTypeOf<EventOf<"leaflet-map", "onclick">>().toEqualTypeOf<MapPointerEvent>();
    expectTypeOf<Tags["leaflet-map"]>().toHaveProperty("onmoveend");
    expectTypeOf<Tags["leaflet-map"]>().toHaveProperty("onclick");
    expectTypeOf<EventOf<"leaflet-marker", "ondragend">["distance"]>().toEqualTypeOf<number>();
    expectTypeOf<EventOf<"leaflet-marker", "onmove">["latlng"]>().toEqualTypeOf<LatLng>();
    expectTypeOf<
      EventOf<"leaflet-wms-tile-layer", "ontileerror">["tile"]
    >().toEqualTypeOf<HTMLElement>();
    expectTypeOf<EventOf<"leaflet-geojson", "onpopupopen">["layer"]>().toEqualTypeOf<Layer>();
    expectTypeOf<Tags["leaflet-image-overlay"]>().toHaveProperty("onerror");
    expectTypeOf<Tags["leaflet-video-overlay"]>().toHaveProperty("onload");
    expectTypeOf<Tags["leaflet-arcgis-map-layer"]>().toHaveProperty("onloading");
    expectTypeOf<Tags["leaflet-circle"]>().toHaveProperty("ontooltipclose");
    expectTypeOf<Tags["leaflet-circle"]>().not.toHaveProperty("onmoveend");
    expectTypeOf<Tags["leaflet-marker"]>().not.toHaveProperty("ontileload");
    expectTypeOf<Tags["leaflet-popup"]>().not.toHaveProperty("onpopupopen");
  });

  it("types the functions and the hits of a canvas layer", () => {
    interface Plane {
      readonly name: string;
    }
    type Tag = Tags["leaflet-canvas-layer"];
    expectTypeOf<{
      draw: (context: CanvasRenderingContext2D, view: CanvasLayerView) => void;
      hitTest: (point: { x: number }) => Plane | undefined;
      onclick: (event: LayerHitEvent<Plane>) => void;
      onpointerover: (event: LayerPointerEvent) => void;
      padding: number;
    }>().toExtend<Tag>();
    expectTypeOf<{ onclick: (event: KeyboardEvent) => void }>().not.toExtend<Tag>();
    expectTypeOf<Tag>().not.toHaveProperty("redraw");
    expectTypeOf<Tag>().not.toHaveProperty("onClick");

    expectTypeOf<{
      url: string;
      hitTest: () => Promise<Plane | undefined>;
      giveUpAfter: number;
      onclick: (event: LayerHitEvent<Plane>) => void;
    }>().toExtend<Tags["leaflet-tile-layer"]>();

    expectTypeOf<{
      url: string;
      urlValues: { apikey: string | undefined };
    }>().toExtend<Tags["leaflet-tile-layer"] & Tags["leaflet-wms-tile-layer"]>();
    expectTypeOf<{ urlValues: { apikey: object } }>().not.toExtend<Tags["leaflet-tile-layer"]>();

    type Wms = Tags["leaflet-wms-tile-layer"] & Tags["leaflet-wms-worker-layer"];
    expectTypeOf<{
      infoFormat: string;
      queryLayers: string;
      featureCount: number;
      onclick: (event: LayerHitEvent<readonly LayerFeature[]>) => void;
    }>().toExtend<Wms>();
    expectTypeOf<Wms>().not.toHaveProperty("featuresAt");
    expectTypeOf<Wms>().not.toHaveProperty("mapAt");

    type Own = LeafletElementProps<CanvasLayerElement<Plane>>;
    expectTypeOf<Parameters<NonNullable<Own["onclick"]>>[0]["hit"]>().toEqualTypeOf<Plane>();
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

  it("types leaflet-login-needed where it can come from", () => {
    type Handler = ((event: CustomEvent<LoginNeeded>) => void) | undefined;
    expectTypeOf<Tags["leaflet-map"]>()
      .toHaveProperty("onleaflet-login-needed")
      .toEqualTypeOf<Handler>();
    expectTypeOf<Tags["leaflet-pane"]>()
      .toHaveProperty("onleaflet-login-needed")
      .toEqualTypeOf<Handler>();
    expectTypeOf<Tags["leaflet-arcgis-image-layer"]>()
      .toHaveProperty("onleaflet-login-needed")
      .toEqualTypeOf<Handler>();
    expectTypeOf<Tags["leaflet-arcgis-map-layer"]>().not.toHaveProperty("loginNeeded");
    expectTypeOf<Tags["leaflet-marker"]>().not.toHaveProperty("onleaflet-login-needed");
  });

  it("rejects React's own handlers on layers, which never run", () => {
    expectTypeOf<Tags["leaflet-marker"]>().not.toHaveProperty("onClick");
    expectTypeOf<Tags["leaflet-circle"]>().not.toHaveProperty("onPointerOver");
    expectTypeOf<Tags["leaflet-marker"]>().toHaveProperty("children");
  });
});
