// @vitest-environment jsdom
import type { Tooltip } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { CircleElement, DivOverlayElement, MarkerElement, TooltipElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

const onMarker = (attributes: string) => {
  const { root, map } = inPane(
    `<leaflet-marker latlng="10, 20"><leaflet-tooltip ${attributes}>Label</leaflet-tooltip></leaflet-marker>`,
  );
  return {
    map,
    marker: query(root, "leaflet-marker", MarkerElement),
    tooltip: query(root, "leaflet-tooltip", TooltipElement),
  };
};

describe("TooltipElement", () => {
  it("is registered as <leaflet-tooltip> and extends DivOverlayElement", () => {
    expect(TooltipElement.elementName).toBe("leaflet-tooltip");
    expect(customElements.get("leaflet-tooltip")).toBe(TooltipElement);
    expect(document.createElement("leaflet-tooltip")).toBeInstanceOf(DivOverlayElement);
    expectTypeOf<TooltipElement["leaflet"]>().toEqualTypeOf<Tooltip | undefined>();
  });

  it("binds a tooltip to its layer, showing the element's children", () => {
    const { marker, tooltip } = onMarker("");

    expect(leafletOf(marker).getTooltip()).toBe(leafletOf(tooltip));
    expect(leafletOf(marker).isTooltipOpen()).toBe(false);
    const content = leafletOf(tooltip).getContent();
    expect(content instanceof Node ? content.textContent : content).toBe("Label");
  });

  it("shows a permanent tooltip, reflected in the open attribute", async () => {
    const { marker, tooltip } = onMarker("permanent");
    await settle();

    expect(leafletOf(marker).isTooltipOpen()).toBe(true);
    expect(tooltip.hasAttribute("open")).toBe(true);
  });

  it("opens and closes with the open attribute", () => {
    const { marker, tooltip } = onMarker("");

    tooltip.setAttribute("open", "");
    expect(leafletOf(marker).isTooltipOpen()).toBe(true);

    tooltip.removeAttribute("open");
    expect(leafletOf(marker).isTooltipOpen()).toBe(false);
  });

  it("passes its options to Leaflet", () => {
    const { tooltip } = onMarker(`direction="top" sticky opacity="0.5" offset="0, -10"`);

    expect(leafletOf(tooltip).options).toMatchObject({
      direction: "top",
      sticky: true,
      opacity: 0.5,
    });
    expect(leafletOf(tooltip).options.offset).toMatchObject({ x: 0, y: -10 });
  });

  it("ignores an unknown direction", () => {
    const { tooltip } = onMarker(`direction="sideways"`);
    expect(tooltip.direction).toBeUndefined();
  });

  it("updates direction and opacity in place", () => {
    const { tooltip } = onMarker("permanent");
    const original = leafletOf(tooltip);

    tooltip.direction = "left";
    tooltip.opacity = 0.3;

    expect(leafletOf(tooltip)).toBe(original);
    expect(original.options).toMatchObject({ direction: "left", opacity: 0.3 });
  });

  it("rebinds when permanent changes", async () => {
    const { marker, tooltip } = onMarker("");
    const original = leafletOf(tooltip);

    tooltip.permanent = true;
    await settle();

    expect(leafletOf(tooltip)).not.toBe(original);
    expect(leafletOf(marker).getTooltip()).toBe(leafletOf(tooltip));
    expect(leafletOf(marker).isTooltipOpen()).toBe(true);
  });

  it("opens on its own at a latlng directly in a pane", () => {
    const { root, map } = inPane(`<leaflet-tooltip latlng="3, 4" open>Here</leaflet-tooltip>`);
    const tooltip = query(root, "leaflet-tooltip", TooltipElement);

    expect(leafletOf(map).hasLayer(leafletOf(tooltip))).toBe(true);
    expect(leafletOf(tooltip).getLatLng()).toMatchObject({ lat: 3, lng: 4 });
  });

  it("keeps the events on it from the map with bubbling-pointer-events of false", async () => {
    const { root, map } = inPane(
      `<leaflet-circle latlng="0, 0" radius="500">
         <leaflet-tooltip permanent interactive>Text</leaflet-tooltip>
       </leaflet-circle>`,
    );
    const tooltip = query(root, "leaflet-tooltip", TooltipElement);
    const log: string[] = [];
    query(root, "leaflet-circle", CircleElement).addEventListener("click", () =>
      log.push("circle"),
    );
    leafletOf(map).on("click", () => log.push("leaflet"));
    map.addEventListener("click", () => log.push("map"));
    const click = () => {
      log.length = 0;
      leafletOf(tooltip)
        .getElement()
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
      return [...log];
    };

    expect(click()).toEqual(["circle", "leaflet", "map"]);
    tooltip.setAttribute("bubbling-pointer-events", "false");
    await settle();
    expect(leafletOf(tooltip).options.bubblingPointerEvents).toBe(false);
    expect(click()).toEqual(["circle"]);
    tooltip.bubblingPointerEvents = undefined;
    await settle();
    expect(click()).toEqual(["circle", "leaflet", "map"]);
  });

  it("unbinds when removed", () => {
    const { marker, tooltip } = onMarker("permanent");
    const layer = leafletOf(marker);

    tooltip.remove();

    expect(layer.getTooltip()).toBeFalsy();
    expect(layer.isTooltipOpen()).toBe(false);
    expect(tooltip.textContent).toBe("Label");
  });
});
