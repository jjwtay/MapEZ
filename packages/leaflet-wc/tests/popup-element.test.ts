// @vitest-environment jsdom
import { Popup } from "leaflet";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import {
  DivOverlayElement,
  LeafletElement,
  MarkerElement,
  PolygonElement,
  PopupElement,
} from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
});

/** A popup bound to a marker. */
const onMarker = (attributes: string, content = "<b>Hello</b>") => {
  const { root, map } = inPane(
    `<leaflet-marker latlng="10, 20"><leaflet-popup ${attributes}>${content}</leaflet-popup></leaflet-marker>`,
  );
  return {
    map,
    marker: query(root, "leaflet-marker", MarkerElement),
    popup: query(root, "leaflet-popup", PopupElement),
  };
};

/** A standalone popup in a pane. */
const standalone = (attributes: string, content = "Hi") => {
  const { root, map } = inPane(`<leaflet-popup ${attributes}>${content}</leaflet-popup>`);
  return { map, popup: query(root, "leaflet-popup", PopupElement) };
};

/** The text Leaflet shows in the popup. */
const shownText = (popup: Popup): string => {
  const content = popup.getContent();
  return content instanceof Node ? (content.textContent ?? "") : String(content);
};

describe("PopupElement", () => {
  it("is registered as <leaflet-popup> and extends DivOverlayElement", () => {
    expect(PopupElement.elementName).toBe("leaflet-popup");
    expect(customElements.get("leaflet-popup")).toBe(PopupElement);
    const element = document.createElement("leaflet-popup");
    expect(element).toBeInstanceOf(DivOverlayElement);
    expect(element).toBeInstanceOf(LeafletElement);
    expectTypeOf<PopupElement["leaflet"]>().toEqualTypeOf<Popup | undefined>();
    expectTypeOf<PopupElement["open"]>().toEqualTypeOf<boolean | undefined>();
  });

  describe("inside a layer element", () => {
    it("binds a popup, closed, showing the element's children", () => {
      const { marker, popup } = onMarker("");
      const leaflet = leafletOf(popup);

      expect(leaflet).toBeInstanceOf(Popup);
      expect(leafletOf(marker).getPopup()).toBe(leaflet);
      expect(leaflet.isOpen()).toBe(false);
      expect(shownText(leaflet)).toBe("Hello");
      expect(popup.childNodes).toHaveLength(0);
    });

    it("opens on its layer with the open attribute", () => {
      const { map, marker, popup } = onMarker("open");

      expect(leafletOf(marker).isPopupOpen()).toBe(true);
      expect(leafletOf(map).hasLayer(leafletOf(popup))).toBe(true);
      expect(leafletOf(popup).getLatLng()).toMatchObject({ lat: 10, lng: 20 });
    });

    it("opens and closes as the open attribute and property change", () => {
      const { marker, popup } = onMarker("");

      popup.open = true;
      expect(leafletOf(marker).isPopupOpen()).toBe(true);
      expect(popup.hasAttribute("open")).toBe(true);

      popup.removeAttribute("open");
      expect(leafletOf(marker).isPopupOpen()).toBe(false);
      expect(popup.open).toBeUndefined();
    });

    it("reflects Leaflet opening and closing it in the open attribute", async () => {
      const { marker, popup } = onMarker("");
      const original = leafletOf(popup);

      leafletOf(marker).openPopup();
      await settle();
      expect(popup.hasAttribute("open")).toBe(true);
      expect(popup.open).toBe(true);

      leafletOf(marker).closePopup();
      await settle();
      expect(popup.hasAttribute("open")).toBe(false);
      expect(leafletOf(popup)).toBe(original);
    });

    it("rebinds, still open, when its layer is replaced", async () => {
      const { marker, popup } = onMarker("open");
      const before = leafletOf(marker);

      marker.setAttribute("leaflet-title", "New");
      await settle();

      expect(leafletOf(marker)).not.toBe(before);
      expect(leafletOf(marker).getPopup()).toBe(leafletOf(popup));
      expect(leafletOf(marker).isPopupOpen()).toBe(true);
      expect(popup.hasAttribute("open")).toBe(true);
    });

    it("binds to vector layers too", () => {
      const { root } = inPane(
        `<leaflet-polygon latlngs="[[0, 0], [0, 10], [10, 10]]"><leaflet-popup open>Area</leaflet-popup></leaflet-polygon>`,
      );
      const polygon = query(root, "leaflet-polygon", PolygonElement);
      const popup = query(root, "leaflet-popup", PopupElement);

      expect(leafletOf(polygon).getPopup()).toBe(leafletOf(popup));
      expect(leafletOf(polygon).isPopupOpen()).toBe(true);
    });

    it("waits for its layer element to have a layer", () => {
      const { root } = inPane(
        `<leaflet-marker><leaflet-popup open>Hi</leaflet-popup></leaflet-marker>`,
      );
      const marker = query(root, "leaflet-marker", MarkerElement);
      const popup = query(root, "leaflet-popup", PopupElement);
      expect(popup.leaflet).toBeUndefined();

      marker.setAttribute("latlng", "1, 2");

      expect(leafletOf(marker).getPopup()).toBe(leafletOf(popup));
      expect(leafletOf(marker).isPopupOpen()).toBe(true);
    });

    it("unbinds and takes its children back when removed", () => {
      const { marker, popup } = onMarker("open");
      const layer = leafletOf(marker);

      popup.remove();

      expect(layer.getPopup()).toBeFalsy();
      expect(layer.isPopupOpen()).toBe(false);
      expect(popup.leaflet).toBeUndefined();
      expect(popup.innerHTML).toBe("<b>Hello</b>");
    });
  });

  describe("directly in a map or pane", () => {
    it("opens at its latlng with the open attribute", () => {
      const { map, popup } = standalone(`latlng="5, 6" open`);

      expect(leafletOf(map).hasLayer(leafletOf(popup))).toBe(true);
      expect(leafletOf(popup).getLatLng()).toMatchObject({ lat: 5, lng: 6 });
      expect(shownText(leafletOf(popup))).toBe("Hi");
    });

    it("stays closed without the open attribute", () => {
      const { map, popup } = standalone(`latlng="5, 6"`);

      expect(leafletOf(popup).isOpen()).toBe(false);
      expect(leafletOf(map).hasLayer(leafletOf(popup))).toBe(false);
    });

    it("needs a latlng", () => {
      const { popup } = standalone("open");
      expect(popup.leaflet).toBeUndefined();

      popup.latLng = [1, 2];
      expect(leafletOf(popup).isOpen()).toBe(true);
    });

    it("moves when its latlng changes, without replacing the popup", () => {
      const { popup } = standalone(`latlng="5, 6" open`);
      const original = leafletOf(popup);

      popup.setAttribute("latlng", "7, 8");

      expect(leafletOf(popup)).toBe(original);
      expect(original.getLatLng()).toMatchObject({ lat: 7, lng: 8 });
    });

    it("clears the open attribute when closed, such as by its close button", async () => {
      const { popup } = standalone(`latlng="5, 6" open`);

      leafletOf(popup).close();
      await settle();

      expect(popup.hasAttribute("open")).toBe(false);
    });

    it("reopens on a replaced map", async () => {
      const { map, popup } = standalone(`latlng="5, 6" open`);

      map.setAttribute("crs", "EPSG4326");
      await settle();

      expect(leafletOf(map).hasLayer(leafletOf(popup))).toBe(true);
      expect(popup.hasAttribute("open")).toBe(true);
    });

    it("closes when removed", () => {
      const { map, popup } = standalone(`latlng="5, 6" open`);
      const leaflet = leafletOf(popup);

      popup.remove();

      expect(leafletOf(map).hasLayer(leaflet)).toBe(false);
      expect(popup.textContent).toBe("Hi");
    });
  });

  describe("content", () => {
    it("shows children added later", async () => {
      const { popup } = standalone(`latlng="0, 0" open`, "");
      const paragraph = document.createElement("p");
      paragraph.textContent = "Added";

      popup.append(paragraph);
      await settle();

      expect(shownText(leafletOf(popup))).toBe("Added");
      expect(paragraph.isConnected).toBe(true);
    });

    it("keeps the same nodes, so changes to them show", () => {
      const { popup } = standalone(`latlng="0, 0" open`, `<span id="count">1</span>`);
      const count = document.getElementById("count");

      if (count) {
        count.textContent = "2";
      }

      expect(shownText(leafletOf(popup))).toBe("2");
    });
  });

  describe("options", () => {
    it("passes its options to Leaflet", () => {
      const { popup } = standalone(
        `latlng="0, 0" max-width="200" min-width="80" max-height="150" auto-pan="false"
         auto-pan-padding="10, 20" keep-in-view close-button="false" close-button-label="Shut"
         auto-close="false" close-on-escape-key="false" close-on-click="false" track-resize="false"
         offset="1, 2" leaflet-class-name="note" interactive pane="markerPane"`,
      );

      expect(leafletOf(popup).options).toMatchObject({
        maxWidth: 200,
        minWidth: 80,
        maxHeight: 150,
        autoPan: false,
        keepInView: true,
        closeButton: false,
        closeButtonLabel: "Shut",
        autoClose: false,
        closeOnEscapeKey: false,
        closeOnClick: false,
        trackResize: false,
        className: "note",
        interactive: true,
        pane: "markerPane",
      });
      expect(leafletOf(popup).options.autoPanPadding).toMatchObject({ x: 10, y: 20 });
      expect(leafletOf(popup).options.offset).toMatchObject({ x: 1, y: 2 });
    });

    it("shows its attribution on the map while it is open", async () => {
      const { map, popup } = standalone(`latlng="0, 0" attribution="© Notes"`);
      const shown = () =>
        leafletOf(map).getContainer().querySelector(".leaflet-control-attribution")?.textContent;

      expect(shown()).not.toContain("© Notes");
      popup.open = true;
      expect(shown()).toContain("© Notes");
      popup.attribution = "© Others";
      await settle();
      expect(shown()).toContain("© Others");
      expect(shown()).not.toContain("© Notes");
      popup.open = false;
      expect(shown()).not.toContain("© Others");
    });

    it("updates layout options in place", () => {
      const { popup } = standalone(`latlng="0, 0" open`);
      const original = leafletOf(popup);

      popup.maxWidth = 120;
      popup.minWidth = 60;
      popup.maxHeight = 90;
      popup.setAttribute("offset", "3, 4");
      popup.autoPan = false;
      popup.autoClose = false;

      expect(leafletOf(popup)).toBe(original);
      expect(original.options).toMatchObject({
        maxWidth: 120,
        minWidth: 60,
        maxHeight: 90,
        autoPan: false,
        autoClose: false,
      });
      expect(original.options.offset).toMatchObject({ x: 3, y: 4 });
    });

    it("replaces the popup for other options, keeping it open", async () => {
      const { marker, popup } = onMarker("open");
      const original = leafletOf(popup);

      popup.setAttribute("close-button", "false");
      await settle();

      expect(leafletOf(popup)).not.toBe(original);
      expect(leafletOf(popup).options.closeButton).toBe(false);
      expect(leafletOf(marker).getPopup()).toBe(leafletOf(popup));
      expect(leafletOf(marker).isPopupOpen()).toBe(true);
      expect(shownText(leafletOf(popup))).toBe("Hello");
    });
  });
});
