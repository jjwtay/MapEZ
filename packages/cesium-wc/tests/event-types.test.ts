import type { CesiumWidget, ImageryLayer } from "cesium";
import { describe, expectTypeOf, it } from "vitest";
import type {
  ArcGISFeatureLayerElement,
  ArcGISMapLayerElement,
  FeatureOverlay,
  LayerFeature,
  LayerHitEvent,
  MapElement,
  MapPointerEvent,
  ShapeFeature,
  TileLayerElement,
  WMSTileLayerElement,
} from "../src/index.js";

// Only the types matter, so none of these is called.
const inLists = (
  map: MapElement,
  tiles: TileLayerElement<string>,
  wms: WMSTileLayerElement,
  arcgis: ArcGISMapLayerElement,
  features: ArcGISFeatureLayerElement,
) => {
  for (const one of [arcgis, features]) {
    one.addEventListener("click", ({ latlng, hit }) => {
      expectTypeOf(latlng).toEqualTypeOf<MapPointerEvent["latlng"]>();
      expectTypeOf(hit).toEqualTypeOf<readonly LayerFeature[] | readonly ShapeFeature[]>();
    });
    one.addEventListener("cesium-ready", ({ detail }) => {
      expectTypeOf(detail).toEqualTypeOf<ImageryLayer | FeatureOverlay>();
    });
  }
  for (const one of [map, tiles, wms]) {
    one.addEventListener("click", ({ latlng }) => {
      expectTypeOf(latlng).toEqualTypeOf<MapPointerEvent["latlng"]>();
    });
  }
};

const listener = (event: LayerHitEvent<string>) => event.hit;
const alone = (map: MapElement, tiles: TileLayerElement<string>) => {
  map.addEventListener("cesium-ready", ({ detail }) => {
    expectTypeOf(detail).toEqualTypeOf<CesiumWidget>();
  });
  tiles.addEventListener("click", listener, { once: true });
  tiles.removeEventListener("click", listener);
};

describe("the events of elements", () => {
  it("have their types in a mixed list", () => {
    expectTypeOf(inLists).returns.toBeVoid();
  });

  it("have their types for one element", () => {
    expectTypeOf(alone).returns.toBeVoid();
  });
});
