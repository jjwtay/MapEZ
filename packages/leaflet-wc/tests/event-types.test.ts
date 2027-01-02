import type { LatLng, LeafletMap, Marker, Polygon, Polyline, Rectangle } from "leaflet";
import { describe, expectTypeOf, it } from "vitest";
import type {
  ArcGISFeatureLayerElement,
  ArcGISImageLayerElement,
  LayerElement,
  LayerFeature,
  LayerHitEvent,
  LayerPointerEvent,
  MapElement,
  MarkerElement,
  PixelValue,
  PolygonElement,
  ShapeFeature,
  TileLayerElement,
  WMSTileLayerElement,
} from "../src/index.js";

// Only the types matter, so none of these is called.
const inLists = (
  map: MapElement,
  marker: MarkerElement,
  polygon: PolygonElement,
  wms: WMSTileLayerElement,
  features: ArcGISFeatureLayerElement,
  heights: ArcGISImageLayerElement,
) => {
  for (const one of [marker, polygon]) {
    one.addEventListener("click", (event) => {
      expectTypeOf(event).toEqualTypeOf<LayerPointerEvent>();
    });
    one.addEventListener("leaflet-ready", ({ detail }) => {
      expectTypeOf(detail).toEqualTypeOf<Marker | Polyline | Polygon | Rectangle>();
    });
  }
  for (const one of [wms, features, heights]) {
    one.addEventListener("click", ({ latlng, hit, passOn }) => {
      expectTypeOf(latlng).toEqualTypeOf<LatLng>();
      expectTypeOf(hit).toEqualTypeOf<
        readonly LayerFeature[] | readonly ShapeFeature[] | PixelValue
      >();
      expectTypeOf(passOn).toBeFunction();
    });
  }
  for (const one of [marker, wms]) {
    one.addEventListener("pointermove", ({ latlng }) => {
      expectTypeOf(latlng).toEqualTypeOf<LatLng>();
    });
  }
  // The events of the map are those of the browser.
  for (const one of [map, marker]) {
    one.addEventListener("click", (event) => expectTypeOf(event).toExtend<PointerEvent>());
  }
};

const listener = (event: LayerHitEvent<string>) => event.hit;
const alone = (
  map: MapElement,
  marker: MarkerElement,
  layer: LayerElement,
  tiles: TileLayerElement<string>,
) => {
  map.addEventListener("leaflet-ready", ({ detail }) => {
    expectTypeOf(detail).toEqualTypeOf<LeafletMap>();
  });
  marker.addEventListener("leaflet-ready", ({ detail }) => {
    expectTypeOf(detail).toEqualTypeOf<Marker>();
  });
  layer.addEventListener("click", (event) => {
    expectTypeOf(event).toEqualTypeOf<LayerPointerEvent>();
  });
  tiles.addEventListener("click", ({ hit }) => expectTypeOf(hit).toEqualTypeOf<string>());
  tiles.addEventListener("click", listener, { once: true });
  tiles.removeEventListener("click", listener);
  tiles.addEventListener("other", { handleEvent: (event) => event.type });
};

describe("the events of elements", () => {
  it("have their types in a mixed list", () => {
    expectTypeOf(inLists).returns.toBeVoid();
  });

  it("have their types for one element", () => {
    expectTypeOf(alone).returns.toBeVoid();
  });
});
