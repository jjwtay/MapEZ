// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type DivOverlayElement, PopupElement, TooltipElement } from "../src/index.js";
import { inPane, leafletOf, query, settle } from "./helpers.js";

// jsdom has no innerText. Without line breaks and styles, it is the same as textContent.
const hasInnerText = "innerText" in HTMLElement.prototype;
beforeAll(() => {
  const textContent = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  if (!hasInnerText && textContent) {
    Object.defineProperty(HTMLElement.prototype, "innerText", textContent);
  }
});
afterAll(() => {
  if (!hasInnerText) {
    Reflect.deleteProperty(HTMLElement.prototype, "innerText");
  }
});

afterEach(() => {
  document.body.innerHTML = "";
});

const ELEMENTS = [
  ["leaflet-popup", PopupElement],
  ["leaflet-tooltip", TooltipElement],
] as const;

const overlayIn = (
  tag: string,
  type: abstract new (...args: never[]) => DivOverlayElement,
  open: string,
): DivOverlayElement =>
  query(inPane(`<${tag} latlng="0, 0" ${open}><b>old</b></${tag}>`).root, tag, type);

/** The HTML that Leaflet shows, or would show once it is open. */
function shown(element: DivOverlayElement): string {
  const content = leafletOf(element).getContent();
  return content instanceof HTMLElement ? content.innerHTML : String(content);
}

const REPLACEMENTS: Readonly<Record<string, (element: HTMLElement, text: string) => void>> = {
  replaceChildren: (element, text) => element.replaceChildren(text),
  textContent: (element, text) => {
    element.textContent = text;
  },
  innerHTML: (element, text) => {
    element.innerHTML = text;
  },
  innerText: (element, text) => {
    element.innerText = text;
  },
};

describe.each(ELEMENTS)("the content of <%s>", (tag, type) => {
  describe.each(Object.entries(REPLACEMENTS))("replaced with %s", (_, replace) => {
    it.each(["open", ""])("shows only the new content (%s)", async (open) => {
      const element = overlayIn(tag, type, open);
      const leaflet = leafletOf(element);
      replace(element, "new");
      expect(shown(element)).toBe("new");
      await settle();
      expect(shown(element)).toBe("new");
      expect(leafletOf(element)).toBe(leaflet);
      expect(leaflet.isOpen()).toBe(open === "open");
    });

    it("can be replaced twice in a row, and after an append", async () => {
      const element = overlayIn(tag, type, "open");
      replace(element, "one");
      replace(element, "two");
      await settle();
      expect(shown(element)).toBe("two");
      element.append("more");
      replace(element, "three");
      await settle();
      expect(shown(element)).toBe("three");
      replace(element, "four");
      element.append(" and more");
      await settle();
      expect(shown(element)).toBe("four and more");
    });

    it("can be made empty", async () => {
      const element = overlayIn(tag, type, "open");
      replace(element, "");
      await settle();
      expect(shown(element)).toBe("");
    });

    it("has the new content when the overlay is rebuilt or removed", async () => {
      const element = overlayIn(tag, type, "open");
      replace(element, "new");
      const before = leafletOf(element);
      element.setAttribute("leaflet-class-name", "note");
      await settle();
      expect(leafletOf(element)).not.toBe(before);
      expect(shown(element)).toBe("new");
      element.remove();
      expect(element.childNodes).toHaveLength(1);
      expect(element.innerHTML).toBe("new");
      replace(element, "without an overlay");
      expect(element.childNodes).toHaveLength(1);
      expect(element.innerHTML).toBe("without an overlay");
    });
  });

  it("can be read as if it were in the element", async () => {
    const element = overlayIn(tag, type, "open");
    expect(element.textContent).toBe("old");
    expect(element.innerText).toBe("old");
    expect(element.innerHTML).toBe("<b>old</b>");
    element.append(" & new");
    const read = () => [element.textContent, element.innerText, element.innerHTML];
    const expected = ["old & new", "old & new", "<b>old</b> &amp; new"];
    expect(read()).toEqual(expected);
    await settle();
    expect(read()).toEqual(expected);
    element.innerHTML += "<i>!</i>";
    expect(shown(element)).toBe("<b>old</b> &amp; new<i>!</i>");
  });

  it("can be replaced by nodes of its own", async () => {
    const element = overlayIn(tag, type, "open");
    const child = leafletOf(element).getContent();
    const bold = child instanceof HTMLElement ? child.firstChild : undefined;
    element.replaceChildren("before ", bold ?? "", " after");
    await settle();
    expect(shown(element)).toBe("before <b>old</b> after");
  });

  it("keeps its order when it is removed right after an append", () => {
    const element = overlayIn(tag, type, "open");
    element.append("new");
    element.remove();
    expect(element.textContent).toBe("oldnew");
  });

  it("lays the overlay out again", async () => {
    const element = overlayIn(tag, type, "open");
    const update = vi.spyOn(leafletOf(element), "update");
    element.textContent = "new";
    await settle();
    expect(update).toHaveBeenCalled();
  });
});

/** An element of React with a child for each name. */
const list = (...names: readonly string[]): ReactNode =>
  createElement("div", null, ...names.map((name) => createElement("p", { key: name }, name)));

describe("a popup in React 19", () => {
  let host: HTMLElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  /** Renders a popup, and gives the HTML that it shows. */
  const render = async (content: ReactNode): Promise<string> => {
    await act(async () => {
      root.render(
        createElement(
          "leaflet-map",
          { center: [0, 0], zoom: 2 },
          createElement("leaflet-popup", { latLng: [0, 0], open: true }, content),
        ),
      );
    });
    return shown(query(host, "leaflet-popup", PopupElement));
  };

  it("shows its text when only that changes", async () => {
    expect(await render("one")).toBe("one");
    expect(await render("two")).toBe("two");
    expect(await render("three")).toBe("three");
    expect(await render(createElement("b", null, "bold"))).toBe("<b>bold</b>");
  });

  it("can have children that come and go in an element that stays", async () => {
    expect(await render(list("b"))).toBe("<div><p>b</p></div>");
    expect(await render(list("a", "b"))).toBe("<div><p>a</p><p>b</p></div>");
    expect(await render(list("a"))).toBe("<div><p>a</p></div>");
    expect(await render(list("c"))).toBe("<div><p>c</p></div>");
  });
});
