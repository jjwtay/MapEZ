// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { defineContent, returnContent, takeContent } from "../src/index.js";

class NoteElement extends HTMLElement {
  static {
    defineContent(this);
  }
}
customElements.define("x-note", NoteElement);

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** An element whose children are in another one. */
function setup(html = "<b>one</b> two") {
  const note = document.createElement("x-note");
  note.innerHTML = html;
  document.body.append(note);
  return { note, content: takeContent(note) };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the content of an element", () => {
  it("moves to another element, and comes back", () => {
    const { note, content } = setup();
    expect(content.innerHTML).toBe("<b>one</b> two");
    expect(note.childNodes).toHaveLength(0);
    returnContent(note);
    expect(note.childNodes).toHaveLength(2);
    expect(content.childNodes).toHaveLength(0);
    returnContent(note);
    expect(note.childNodes).toHaveLength(2);
  });

  it("can be read and replaced while it is there", () => {
    const { note, content } = setup();
    expect(note.textContent).toBe("one two");
    expect(note.innerHTML).toBe("<b>one</b> two");
    note.textContent = "<three>";
    expect(content.innerHTML).toBe("&lt;three&gt;");
    note.innerHTML = "<i>four</i>";
    expect(content.innerHTML).toBe("<i>four</i>");
    note.replaceChildren("five", document.createElement("hr"));
    expect(content.innerHTML).toBe("five<hr>");
    expect(note.childNodes).toHaveLength(0);
  });

  it("has children that can change one by one, as React does it", () => {
    const { note, content } = setup("<b></b><i></i>");
    const [b, i] = content.children;
    const [u, s] = [document.createElement("u"), document.createElement("s")];
    expect(note.insertBefore(u, i ?? null)).toBe(u);
    expect(content.innerHTML).toBe("<b></b><u></u><i></i>");
    expect(note.replaceChild(s, u)).toBe(u);
    expect(b && note.removeChild(b)).toBe(b);
    expect(content.innerHTML).toBe("<s></s><i></i>");
  });

  it("gets what is added to the element", async () => {
    const { note, content } = setup("one");
    note.append(" two");
    expect(note.textContent).toBe("one two");
    await settle();
    expect(content.textContent).toBe("one two");
    note.append("gone");
    note.textContent = "three";
    await settle();
    expect(content.textContent).toBe("three");
  });

  it("stays in order when it comes back with something new", async () => {
    const { note, content } = setup("one");
    note.append(" two");
    returnContent(note);
    await settle();
    expect(note.textContent).toBe("one two");
    expect(content.textContent).toBe("");
    note.append(" three");
    await settle();
    expect(note.childNodes).toHaveLength(3);
  });

  it("is that of any element while it is not moved", () => {
    const note = document.createElement("x-note");
    note.append("one");
    const b = note.insertBefore(document.createElement("b"), null);
    expect(note.innerHTML).toBe("one<b></b>");
    note.replaceChild(document.createElement("i"), b);
    expect(note.innerHTML).toBe("one<i></i>");
    note.replaceChildren("two");
    expect(note.removeChild(note.childNodes[0] ?? b).textContent).toBe("two");
    note.textContent = "three";
    expect(note.textContent).toBe("three");
  });
});
