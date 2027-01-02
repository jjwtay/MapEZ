// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import * as api from "../src/index.js";

type Tags = api.LeafletElementTagNameMap;

const TAGS = {
  "leaflet-map": api.MapElement,
  "leaflet-pane": api.PaneElement,
  "leaflet-tile-layer": api.TileLayerElement,
  "leaflet-wms-tile-layer": api.WMSTileLayerElement,
  "leaflet-wms-worker-layer": api.WMSWorkerLayerElement,
  "leaflet-wmts-worker-layer": api.WMTSWorkerLayerElement,
  "leaflet-arcgis-feature-layer": api.ArcGISFeatureLayerElement,
  "leaflet-arcgis-image-layer": api.ArcGISImageLayerElement,
  "leaflet-arcgis-map-layer": api.ArcGISMapLayerElement,
  "leaflet-canvas-layer": api.CanvasLayerElement,
  "leaflet-image-overlay": api.ImageOverlayElement,
  "leaflet-video-overlay": api.VideoOverlayElement,
  "leaflet-svg-overlay": api.SVGOverlayElement,
  "leaflet-marker": api.MarkerElement,
  "leaflet-icon": api.IconElement,
  "leaflet-default-icon": api.DefaultIconElement,
  "leaflet-div-icon": api.DivIconElement,
  "leaflet-polyline": api.PolylineElement,
  "leaflet-polygon": api.PolygonElement,
  "leaflet-rectangle": api.RectangleElement,
  "leaflet-circle-marker": api.CircleMarkerElement,
  "leaflet-circle": api.CircleElement,
  "leaflet-canvas-renderer": api.CanvasRendererElement,
  "leaflet-svg-renderer": api.SVGRendererElement,
  "leaflet-layer-group": api.LayerGroupElement,
  "leaflet-feature-group": api.FeatureGroupElement,
  "leaflet-geojson": api.GeoJSONElement,
  "leaflet-control": api.CustomControlElement,
  "leaflet-scale-control": api.ScaleControlElement,
  "leaflet-zoom-control": api.ZoomControlElement,
  "leaflet-attribution-control": api.AttributionControlElement,
  "leaflet-fullscreen-control": api.FullscreenControlElement,
  "leaflet-layers-control": api.LayersControlElement,
  "leaflet-popup": api.PopupElement,
  "leaflet-tooltip": api.TooltipElement,
} satisfies { readonly [K in keyof Tags]: new () => Tags[K] };

describe("defineLeafletElements", () => {
  beforeAll(() => {
    api.defineLeafletElements();
  });

  it("registers every concrete element under its tag name", () => {
    for (const [tag, element] of Object.entries(TAGS)) {
      expect({ tag, defined: customElements.get(tag) }).toStrictEqual({ tag, defined: element });
      expect(element.elementName).toBe(tag);
    }
  });

  it("skips tags that are already registered", () => {
    expect(() => api.defineLeafletElements()).not.toThrow();
  });

  it("registers in the given registry", () => {
    const defined = new Map<string, CustomElementConstructor>();
    const registry: Pick<CustomElementRegistry, "get" | "define"> = {
      get: (name) => defined.get(name),
      define: (name, element) => {
        defined.set(name, element);
      },
    };

    api.defineLeafletElements(registry);

    expect(new Set(defined.keys())).toStrictEqual(new Set(Object.keys(TAGS)));
  });
});
