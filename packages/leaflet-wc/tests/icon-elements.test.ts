// @vitest-environment jsdom
import { DefaultIcon, DivIcon, type Icon, type IconOptions, Marker } from "leaflet";
import { defineOptions } from "@mapez/element-core";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  ContentElement,
  DefaultIconElement,
  DivIconElement,
  IconElement,
  MapElement,
  MarkerElement,
  MarkerIconElement,
  PopupElement,
  TooltipElement,
} from "../src/index.js";
import { inPane, leafletOf, mount, query, settle } from "./helpers.js";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** A marker on a map with the given children. */
const setup = (html: string, attributes = "") => {
  const { root, map } = inPane(
    `<leaflet-marker latlng="1, 2" ${attributes}>${html}</leaflet-marker>`,
  );
  const element = query(root, "leaflet-marker", MarkerElement);
  const marker = leafletOf(element);
  return { root, map, element, marker };
};

const shownOf = (element: MarkerElement): HTMLElement => {
  const shown = leafletOf(element).getElement();
  if (!shown) throw new Error("Expected the marker to be on the map");
  return shown;
};

/** An icon of a plugin, with an option of its own. */
class StarIcon extends DivIcon {
  readonly points: number;

  constructor(points: number, options: Partial<IconOptions>) {
    super({ ...options, html: "★".repeat(points) });
    this.points = points;
  }
}

class StarIconElement extends MarkerIconElement<StarIcon> {
  declare sizes: readonly number[] | undefined;

  static {
    defineOptions<StarIconElement, StarIcon>(this, { sizes: {} });
  }

  protected override createIcon(): StarIcon {
    return new StarIcon(Number(this.dataset["points"]), this.leafletOptions<IconOptions>());
  }
}
customElements.define("star-icon", StarIconElement);

describe("the elements for icons", () => {
  it.each([
    ["leaflet-icon", IconElement],
    ["leaflet-default-icon", DefaultIconElement],
    ["leaflet-div-icon", DivIconElement],
  ])("<%s> is the element of an icon", (tag, type) => {
    expect(type.elementName).toBe(tag);
    expect(customElements.get(tag)).toBe(type);
    expect(document.createElement(tag)).toBeInstanceOf(MarkerIconElement);
    expect(document.createElement(tag)).toBeInstanceOf(ContentElement);
  });

  it("have the types of Leaflet", () => {
    expectTypeOf<IconElement["leaflet"]>().toEqualTypeOf<Icon | undefined>();
    expectTypeOf<DefaultIconElement["leaflet"]>().toEqualTypeOf<DefaultIcon | undefined>();
    expectTypeOf<DivIconElement["leaflet"]>().toEqualTypeOf<DivIcon | undefined>();
    expectTypeOf<DefaultIconElement["color"]>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<DivIconElement["iconSize"]>().toEqualTypeOf<IconOptions["iconSize"]>();
  });

  it("pass their options to Leaflet", () => {
    const { root, marker } = setup(
      `<leaflet-icon icon-url="a.png" icon-retina-url="a2.png" icon-size="38, 95" icon-anchor="22, 94"
        popup-anchor="-3, -76" tooltip-anchor="5, 6" shadow-url="s.png" shadow-retina-url="s2.png"
        shadow-size="68" shadow-anchor="4, 62" leaflet-class-name="mine" cross-origin></leaflet-icon>`,
    );
    const icon = leafletOf(query(root, "leaflet-icon", IconElement));
    expect(marker.getIcon()).toBe(icon);
    expect(icon.options).toMatchObject({
      iconUrl: "a.png",
      iconRetinaUrl: "a2.png",
      iconSize: { x: 38, y: 95 },
      iconAnchor: { x: 22, y: 94 },
      popupAnchor: { x: -3, y: -76 },
      tooltipAnchor: { x: 5, y: 6 },
      shadowUrl: "s.png",
      shadowRetinaUrl: "s2.png",
      shadowSize: 68,
      shadowAnchor: { x: 4, y: 62 },
      className: "mine",
      crossOrigin: true,
    });
    const shown = marker.getElement();
    expect(shown?.getAttribute("src")).toBe("a.png");
    expect(shown?.classList.contains("mine")).toBe(true);
    expect(shown?.style.width).toBe("38px");
    expect(document.querySelector(".leaflet-marker-shadow")?.getAttribute("src")).toBe("s.png");
  });

  it("can leave the size to the page", () => {
    const { root, element } = setup(`<leaflet-div-icon icon-size="auto">text</leaflet-div-icon>`);
    const icon = query(root, "leaflet-div-icon", DivIconElement);
    expect([icon.iconSize, shownOf(element).style.width]).toEqual([null, ""]);
  });

  it("paint the pin of Leaflet in a color", async () => {
    const { root, element, marker } = setup(
      `<leaflet-default-icon color="crimson"></leaflet-default-icon>`,
    );
    const icon = query(root, "leaflet-default-icon", DefaultIconElement);
    expect(icon.leaflet).toBeInstanceOf(DefaultIcon);
    expect(shownOf(element).getAttribute("src")).toContain("crimson");
    const shown = shownOf(element);
    icon.color = "#00ff00";
    await settle();
    expect(shownOf(element).getAttribute("src")).toContain("%2300ff00");
    expect([element.leaflet === marker, shownOf(element) === shown]).toEqual([true, true]);
  });

  it("give the marker a new icon once for all changes of a task", async () => {
    const { root, element, marker } = setup(
      `<leaflet-div-icon icon-size="30, 30"><b>12</b></leaflet-div-icon>`,
    );
    const icon = query(root, "leaflet-div-icon", DivIconElement);
    const before = leafletOf(icon);
    const shown = shownOf(element);
    const ready = vi.fn<(event: CustomEvent<Icon>) => void>();
    icon.addEventListener("leaflet-ready", ready);
    const setIcon = vi.spyOn(marker, "setIcon");
    icon.iconSize = [40, 40];
    icon.leafletClassName = "badge";
    icon.bgPos = [3, 4];
    await settle();
    expect(setIcon.mock.calls).toEqual([[leafletOf(icon)]]);
    expect(ready.mock.calls.map(([{ detail }]) => detail)).toEqual([leafletOf(icon)]);
    expect([icon.leaflet === before, shownOf(element) === shown]).toEqual([false, true]);
    expect(shown.className).toContain("badge");
    expect(shown.style).toMatchObject({ width: "40px", backgroundPosition: "-3px -4px" });
    expect(shown.textContent).toBe("12");
    icon.removeAttribute("icon-size");
    icon.iconSize = undefined;
    icon.leafletClassName = "";
    await settle();
    expect(shown.style.width).toBe("12px");
    expect(shown.classList.contains("leaflet-div-icon")).toBe(false);
  });

  it("keep the icon when a list has the same numbers, as in each render of React", async () => {
    const { root } = setup(`<leaflet-div-icon></leaflet-div-icon>`);
    const icon = query(root, "leaflet-div-icon", DivIconElement);
    icon.iconSize = [40, 40];
    await settle();
    const before = leafletOf(icon);
    icon.iconSize = [40, 40];
    await settle();
    expect(icon.leaflet).toBe(before);
    const size: [number, number] = [40, 41];
    icon.iconSize = size;
    await settle();
    expect(icon.leaflet).not.toBe(before);
    size[0] = 50;
    icon.iconSize = size;
    await settle();
    expect(shownOf(query(root, "leaflet-marker", MarkerElement)).style.width).toBe("50px");
  });

  it("give the marker its own icon back when they are removed, or that of Leaflet", () => {
    const own = new DivIcon({ html: "own" });
    const { root, element, marker } = setup(`<leaflet-div-icon>child</leaflet-div-icon>`);
    const icon = query(root, "leaflet-div-icon", DivIconElement);
    element.icon = own;
    expect([marker.getIcon() === icon.leaflet, element.icon === own]).toEqual([true, true]);
    icon.remove();
    expect([marker.getIcon() === own, icon.leaflet, icon.innerHTML]).toEqual([
      true,
      undefined,
      "child",
    ]);
    element.icon = undefined;
    expect(element.leaflet).toBe(marker);
    expect(marker.getIcon()).toBe(Marker.defaultOptions.icon);
    element.append(icon);
    expect(marker.getIcon()).toBe(icon.leaflet);
  });

  it("count in the order of the page when there are several", () => {
    const { root, element, marker } = setup(
      `<leaflet-div-icon id="a">a</leaflet-div-icon><leaflet-div-icon id="b">b</leaflet-div-icon>`,
    );
    const [a, b] = ["#a", "#b"].map((id) => query(root, id, DivIconElement));
    if (!a || !b) throw new Error("Expected two icons");
    expect(marker.getIcon()).toBe(a.leaflet);
    a.remove();
    expect(marker.getIcon()).toBe(b.leaflet);
    element.prepend(a);
    expect(marker.getIcon()).toBe(a.leaflet);
    b.remove();
    expect(marker.getIcon()).toBe(a.leaflet);
  });

  it("leave the icon alone when another one comes after it", () => {
    const { element, marker } = setup(`<leaflet-div-icon><input></leaflet-div-icon>`);
    const input = shownOf(element).querySelector("input");
    input?.focus();
    const setIcon = vi.spyOn(marker, "setIcon");
    element.append(document.createElement("leaflet-default-icon"));
    expect(setIcon).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
  });

  it("move to another marker", () => {
    const { root } = inPane(
      `<leaflet-marker id="a" latlng="1, 2"><leaflet-div-icon>text</leaflet-div-icon></leaflet-marker>
      <leaflet-marker id="b" latlng="3, 4"></leaflet-marker>`,
    );
    const [a, b] = ["#a", "#b"].map((id) => query(root, id, MarkerElement));
    if (!a || !b) throw new Error("Expected two markers");
    b.append(query(root, "leaflet-div-icon", DivIconElement));
    expect([shownOf(a).localName, shownOf(b).textContent]).toEqual(["img", "text"]);
  });

  it("stay when the marker or the map is replaced, or the marker is hidden", async () => {
    const { root, map, element, marker } = setup(
      `<leaflet-div-icon><b>12</b></leaflet-div-icon>`,
      "hidden",
    );
    const icon = query(root, "leaflet-div-icon", DivIconElement);
    const before = leafletOf(icon);
    element.hidden = false;
    expect(shownOf(element).textContent).toBe("12");
    const first = vi.fn<(icon: Icon) => void>();
    element.addEventListener("leaflet-ready", ({ detail }) => first(detail.getIcon()));
    element.alt = "changed";
    await settle();
    expect(first.mock.calls).toEqual([[before]]);
    expect([element.leaflet === marker, icon.leaflet === before]).toEqual([false, true]);
    expect(shownOf(element).textContent).toBe("12");
    map.worldCopyJump = true;
    await settle();
    expect([icon.leaflet === before, shownOf(element).textContent]).toEqual([true, "12"]);
  });

  it("wait for what they need, and are nothing outside of a marker", async () => {
    const root = mount(
      `<leaflet-map center="0, 0" zoom="2"><leaflet-div-icon>lost</leaflet-div-icon>
      <leaflet-marker><leaflet-icon></leaflet-icon></leaflet-marker></leaflet-map>`,
    );
    const lost = query(root, "leaflet-div-icon", DivIconElement);
    expect([lost.leaflet, lost.innerHTML]).toEqual([undefined, "lost"]);
    const marker = query(root, "leaflet-marker", MarkerElement);
    const icon = query(root, "leaflet-icon", IconElement);
    expect(icon.leaflet).toBeUndefined();
    marker.latLng = [1, 2];
    expect(leafletOf(marker).getIcon()).toBe(Marker.defaultOptions.icon);
    icon.iconUrl = "a.png";
    expect(shownOf(marker).getAttribute("src")).toBe("a.png");
    icon.iconUrl = undefined;
    await settle();
    expect(leafletOf(marker).getIcon()).toBe(Marker.defaultOptions.icon);
    expect(query(root, "leaflet-map", MapElement).leaflet).toBeDefined();
  });

  it("can be those of a plugin", async () => {
    const { root, element } = setup(
      `<star-icon data-points="3" leaflet-class-name="stars"></star-icon>`,
    );
    expect(shownOf(element).textContent).toBe("★★★");
    const icon = query(root, "star-icon", StarIconElement);
    expectTypeOf(icon.leaflet).toEqualTypeOf<StarIcon | undefined>();
    icon.dataset["points"] = "4";
    icon.sizes = [1, 2];
    await settle();
    expect([icon.leaflet?.points, shownOf(element).textContent]).toEqual([4, "★★★★"]);
    icon.sizes = [1];
    await settle();
    expect(icon.leaflet?.options).toMatchObject({ sizes: [1] });
  });
});

describe("the children of <leaflet-div-icon>", () => {
  it("are the icon, as if nothing were around them", () => {
    const { root, element } = setup(
      `<leaflet-div-icon icon-size="30, 30"><b>12</b><i>!</i></leaflet-div-icon>`,
    );
    const shown = shownOf(element);
    expect(shown.firstElementChild?.innerHTML).toBe("<b>12</b><i>!</i>");
    expect(shown.firstElementChild).toMatchObject({ style: { display: "contents" } });
    expect(query(root, "leaflet-div-icon", DivIconElement).innerHTML).toBe("<b>12</b><i>!</i>");
  });

  it("can change in place, in each way", async () => {
    const { root, element, marker } = setup(`<leaflet-div-icon><b>12</b></leaflet-div-icon>`);
    const icon = query(root, "leaflet-div-icon", DivIconElement);
    const setIcon = vi.spyOn(marker, "setIcon");
    const shown = shownOf(element);
    const [child] = shown.querySelectorAll("b");
    if (!child) throw new Error("Expected a child");
    icon.append("more");
    await settle();
    expect(shown.textContent).toBe("12more");
    icon.insertBefore(document.createTextNode("before"), child);
    icon.removeChild(child);
    expect(shown.textContent).toBe("beforemore");
    icon.textContent = "new";
    expect([shown.textContent, icon.textContent]).toEqual(["new", "new"]);
    icon.replaceChildren("newer");
    expect(shown.textContent).toBe("newer");
    expect(setIcon).not.toHaveBeenCalled();
  });
});

describe("a popup or tooltip on a marker with an icon", () => {
  it("opens at the anchor of the icon, also when the icon comes later or changes", async () => {
    const { root, element, map } = setup(
      `<leaflet-popup open auto-pan="false">text</leaflet-popup>
      <leaflet-tooltip permanent direction="right">tip</leaflet-tooltip>
      <leaflet-div-icon popup-anchor="10, -20" tooltip-anchor="30, 40">1</leaflet-div-icon>`,
    );
    const popup = leafletOf(query(root, "leaflet-popup", PopupElement));
    const tooltip = leafletOf(query(root, "leaflet-tooltip", TooltipElement));
    const icon = query(root, "leaflet-div-icon", DivIconElement);
    const at = leafletOf(map).latLngToLayerPoint([1, 2]).round();
    const offsets = () =>
      [popup, tooltip].map((overlay) => {
        const [, x, y] =
          /translate3?d?\((-?[\d.]+)px, (-?[\d.]+)px/.exec(
            overlay.getElement()?.style.transform ?? "",
          ) ?? [];
        return [Number(x) - at.x, Number(y) - at.y];
      });
    const first = offsets();
    expect(first[0]).toEqual([10, -20]);
    icon.popupAnchor = [11, -25];
    icon.tooltipAnchor = [33, 44];
    await settle();
    const [popupAt, tooltipAt] = offsets();
    expect(popupAt).toEqual([11, -25]);
    expect(tooltipAt?.map((value, index) => value - (first[1]?.[index] ?? 0))).toEqual([3, 4]);
    element.icon = new DivIcon({ popupAnchor: [1, 2] });
    icon.remove();
    expect(offsets()[0]).toEqual([1, 2]);
  });

  it("opens at the anchor of an icon that changed before", async () => {
    const { root, map } = setup(
      `<leaflet-popup auto-pan="false">text</leaflet-popup><leaflet-div-icon></leaflet-div-icon>`,
    );
    query(root, "leaflet-div-icon", DivIconElement).popupAnchor = [7, -8];
    await settle();
    const element = query(root, "leaflet-popup", PopupElement);
    element.open = true;
    const at = leafletOf(map).latLngToLayerPoint([1, 2]).round();
    expect(leafletOf(element).getElement()?.style.transform).toContain(
      `${at.x + 7}px, ${at.y - 8}px`,
    );
  });

  it("keeps its content and the view when only the look of the icon changes", async () => {
    const { root } = setup(
      `<leaflet-popup open><input></leaflet-popup><leaflet-default-icon color="red"></leaflet-default-icon>`,
    );
    const popup = leafletOf(query(root, "leaflet-popup", PopupElement));
    const setLatLng = vi.spyOn(popup, "setLatLng");
    const input = document.querySelector("input");
    input?.focus();
    query(root, "leaflet-default-icon", DefaultIconElement).color = "blue";
    await settle();
    expect([popup.isOpen(), document.activeElement === input]).toEqual([true, true]);
    expect(setLatLng).not.toHaveBeenCalled();
  });
});
