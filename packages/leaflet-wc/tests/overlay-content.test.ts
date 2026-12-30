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

/** The texts of the `<i>` elements that Leaflet shows. */
const textsOf = (element: DivOverlayElement): readonly string[] =>
  shown(element)
    .split(/<\/?i>/)
    .filter((text) => text !== "");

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

  describe("its children", () => {
    const [first, second, added] = ["first", "second", "added"].map((name) => {
      const child = document.createElement("i");
      child.append(name);
      return child;
    }) as [HTMLElement, HTMLElement, HTMLElement];

    it.each(["open", ""])("can be removed, replaced and put before others (%s)", async (open) => {
      const element = overlayIn(tag, type, open);
      element.replaceChildren(first, second);
      expect(element.insertBefore(added, second)).toBe(added);
      expect(textsOf(element)).toEqual(["first", "added", "second"]);
      expect(element.removeChild(first)).toBe(first);
      expect(first.parentNode).toBeNull();
      expect(textsOf(element)).toEqual(["added", "second"]);
      expect(element.replaceChild(first, second)).toBe(second);
      await settle();
      expect(textsOf(element)).toEqual(["added", "first"]);
    });

    it("can be those that were added just now", async () => {
      const element = overlayIn(tag, type, "open");
      element.replaceChildren(first);
      element.append(second);
      element.insertBefore(added, second);
      expect(element.removeChild(second)).toBe(second);
      await settle();
      expect(textsOf(element)).toEqual(["first", "added"]);
      element.append(first);
      element.insertBefore(second, null);
      await settle();
      expect(textsOf(element)).toEqual(["added", "first", "second"]);
    });

    it("are found without an overlay too", () => {
      const element = overlayIn(tag, type, "open");
      element.replaceChildren(first, second);
      element.remove();
      element.insertBefore(added, second);
      element.removeChild(first);
      element.replaceChild(first, second);
      expect(element.textContent).toBe("addedfirst");
    });

    it("have to be its own", () => {
      const element = overlayIn(tag, type, "open");
      first.remove();
      expect(() => element.removeChild(first)).toThrow(/not a child/);
      expect(() => element.insertBefore(second, first)).toThrow(/child/);
      expect(() => element.replaceChild(second, first)).toThrow(/child/);
      expect(shown(element)).toBe("<b>old</b>");
    });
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

/** Elements of React, one for each name. */
const paragraphs = (...names: readonly string[]): readonly ReactNode[] =>
  names.map((name) => createElement("p", { key: name }, name));

const htmlOf = (names: readonly string[]): string => names.map((name) => `<p>${name}</p>`).join("");

describe.each(ELEMENTS)("<%s> in React 19", (tag, type) => {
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

  /** Renders the element, and gives the HTML that it shows. */
  const render = async (...content: readonly ReactNode[]): Promise<string> => {
    await act(async () => {
      root.render(
        createElement(
          "leaflet-map",
          { center: [0, 0], zoom: 2 },
          createElement(tag, { latLng: [0, 0], open: true }, ...content),
        ),
      );
    });
    return shown(query<DivOverlayElement>(host, tag, type));
  };

  it("shows its text when only that changes", async () => {
    expect(await render("one")).toBe("one");
    expect(await render("two")).toBe("two");
    expect(await render("three")).toBe("three");
    expect(await render(createElement("b", null, "bold"))).toBe("<b>bold</b>");
  });

  it.each([
    ["one before others", ["b"], ["a", "b"]],
    ["one at the end", ["a"], ["a", "b"]],
    ["another order", ["a", "b", "c"], ["c", "a", "b"]],
    ["one less", ["a", "b"], ["b"]],
    ["another one", ["a"], ["b"]],
    ["some of each", ["a", "b", "c"], ["b", "d", "c", "e"]],
    ["none", ["a", "b"], []],
    ["the first ones", [], ["a", "b"]],
  ])("shows its children after a change to %s", async (_, before, after) => {
    expect(await render(...paragraphs(...before))).toBe(htmlOf(before));
    expect(await render(...paragraphs(...after))).toBe(htmlOf(after));
    expect(await render(...paragraphs(...before))).toBe(htmlOf(before));
  });

  it("shows a child that depends on a condition", async () => {
    const details = createElement("p", null, "Details");
    const loading = createElement("p", null, "Loading");
    expect(await render(loading, details)).toBe("<p>Loading</p><p>Details</p>");
    expect(await render(false, details)).toBe("<p>Details</p>");
    expect(await render(loading, details)).toBe("<p>Loading</p><p>Details</p>");
    expect(await render("Text ", details)).toBe("Text <p>Details</p>");
    expect(await render(null, null)).toBe("");
  });

  it("can have children that come and go in an element that stays", async () => {
    expect(await render(createElement("div", null, ...paragraphs("b")))).toBe(
      "<div><p>b</p></div>",
    );
    expect(await render(createElement("div", null, ...paragraphs("a", "b")))).toBe(
      "<div><p>a</p><p>b</p></div>",
    );
    expect(await render(createElement("div", null, ...paragraphs("c")))).toBe(
      "<div><p>c</p></div>",
    );
  });
});
