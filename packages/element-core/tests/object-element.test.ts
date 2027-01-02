// @vitest-environment jsdom
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  defineElements,
  defineOptions,
  isSyncable,
  keepObject,
  ObjectElement,
  parseNumber,
  parseString,
  SYNC,
  syncChildren,
} from "../src/index.js";

/** What an invented library makes of its options. */
class Lamp {
  color: string;
  level: number;
  isOn = true;
  dial = 0;
  constructor(readonly options: { color?: string; level?: number; volts?: number }) {
    this.color = options.color ?? "white";
    this.level = options.level ?? 10;
  }
}

abstract class LightElement<T extends Lamp = Lamp> extends ObjectElement<T> {
  declare color: string | undefined;
  declare label: string | undefined;

  static {
    defineOptions<LightElement, Lamp>(this, {
      color: {
        parse: parseString,
        update: (lamp, color) => {
          lamp.color = color;
        },
      },
      label: { parse: parseString, option: false, update: keepObject },
    });
  }
}

class LampElement extends LightElement {
  static readonly elementName = "x-lamp";
  declare level: number | undefined;
  declare maxVolts: number | undefined;
  declare note: object | undefined;
  declare dial: number | undefined;
  declare room: string | undefined;

  static {
    defineOptions<LampElement, Lamp>(this, {
      level: {
        parse: parseNumber,
        update: (lamp, level) => {
          lamp.level = level;
        },
        reset: (lamp) => {
          lamp.level = 10;
        },
        read: (lamp) => (Number.isNaN(lamp.level) ? undefined : lamp.level),
      },
      maxVolts: { parse: parseNumber, option: "volts" },
      note: {},
      dial: {
        parse: parseNumber,
        option: false,
        onlyChanges: true,
        update: (lamp, dial) => {
          lamp.dial = dial;
        },
      },
      room: { parse: parseString, attribute: "in-room", option: false },
    });
  }

  readonly lamps: Lamp[] = [];
  isPossible = true;
  plug: unknown;

  get lamp(): Lamp | undefined {
    return this.object;
  }
  options(): object {
    return this.objectOptions<Lamp["options"]>();
  }
  protected override attach(): Lamp | undefined {
    if (!this.isPossible) return undefined;
    this.plug = this.parentElement?.id;
    const lamp = new Lamp(this.objectOptions<Lamp["options"]>());
    this.lamps.push(lamp);
    return lamp;
  }
  protected override announce(lamp: Lamp): void {
    this.dispatchEvent(new CustomEvent("lamp-ready", { detail: lamp }));
  }
  protected override detach(lamp: Lamp): void {
    lamp.isOn = false;
  }
  protected override isCurrent(): boolean {
    return this.plug === this.parentElement?.id;
  }
  protected override afterSync(): void {
    syncChildren(this);
  }
}

defineElements([LampElement]);

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

const settle = () => Promise.resolve();

function mount(attributes = ""): LampElement {
  document.body.innerHTML = `<div id="a"><x-lamp ${attributes}></x-lamp></div><div id="b"></div>`;
  const element = document.querySelector("x-lamp");
  if (!(element instanceof LampElement)) throw new Error("Expected a lamp");
  return element;
}

describe("ObjectElement", () => {
  it("reacts to an attribute for each option that can be one, also to those it inherits", () => {
    expect(LampElement.observedAttributes).toEqual([
      "color",
      "label",
      "level",
      "max-volts",
      "dial",
      "in-room",
    ]);
  });

  it("makes its object from the attributes, and tells of it", () => {
    const ready = vi.fn<(event: Event) => void>();
    document.body.addEventListener("lamp-ready", ready, { capture: true, once: true });
    const element = mount(`color="red" max-volts="12" label="Desk" in-room="attic"`);
    expect(element.lamps).toHaveLength(1);
    expect(element.lamp?.options).toEqual({ color: "red", volts: 12 });
    expect(element).toMatchObject({ color: "red", maxVolts: 12, label: "Desk", room: "attic" });
    expect(ready.mock.calls[0]?.[0]).toMatchObject({ detail: element.lamp });
  });

  it("takes any value as a property, also one from before it was defined", () => {
    class LateElement extends LampElement {}
    const early = document.createElement("x-late");
    const note = {};
    Object.assign(early, { color: "blue", note });
    customElements.define("x-late", LateElement);
    document.body.append(early);
    expect(early).toBeInstanceOf(LateElement);
    expect(Object.keys(early)).not.toContain("color");
    expect(early).toMatchObject({ color: "blue", note, lamp: { color: "blue" } });
  });

  it("updates its object in place where that can be done", async () => {
    const element = mount(`color="red"`);
    element.setAttribute("color", "green");
    element.level = 3;
    element.label = "Hall";
    await settle();
    expect(element.lamps).toHaveLength(1);
    expect(element.lamp).toMatchObject({ color: "green", level: 3 });
  });

  it("replaces its object once for all other changes of a task", async () => {
    const element = mount(`color="red"`);
    element.maxVolts = 24;
    element.room = "cellar";
    expect(element.lamps).toHaveLength(1);
    await settle();
    expect(element.lamps.map(({ isOn }) => isOn)).toEqual([false, true]);
    expect(element.lamp?.options).toEqual({ color: "red", volts: 24, level: 10 });
  });

  it("has the default again for an option that is taken away", async () => {
    const element = mount(`color="red" level="3"`);
    element.removeAttribute("level");
    await settle();
    expect(element.lamp?.level).toBe(10);
    expect(element.lamps).toHaveLength(1);
    element.color = undefined;
    await settle();
    expect(element.lamp?.color).toBe("white");
    expect(element.lamps).toHaveLength(2);
  });

  it("says so when an attribute makes no sense, and takes it for none", () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const element = mount(`level="high"`);
    expect(warn.mock.calls).toEqual([[`<x-lamp>: ignoring invalid level="high"`]]);
    expect(element.lamp?.level).toBe(10);
  });

  it("reads what the object has now, and keeps it for the next one", async () => {
    const element = mount(`level="3"`);
    if (element.lamp) element.lamp.level = 7;
    expect(element.level).toBe(7);
    element.maxVolts = 24;
    await settle();
    expect(element.lamp?.level).toBe(7);
    if (element.lamp) element.lamp.level = Number.NaN;
    expect(element.level).toBe(7);
    element.remove();
    expect(element.lamp).toBeUndefined();
    expect(element.level).toBe(7);
  });

  it("has an object only in the document, and a new one where the old does not fit", () => {
    const element = mount();
    const [first] = element.lamps;
    document.querySelector("#b")?.append(element);
    expect(first?.isOn).toBe(false);
    expect(element.lamps).toHaveLength(2);
    element[SYNC]();
    expect(element.lamps).toHaveLength(2);
    element.plug = "elsewhere";
    element[SYNC]();
    expect(element.lamps).toHaveLength(3);
    element.remove();
    element.color = "red";
    element[SYNC]();
    expect(element.lamps.map(({ isOn }) => isOn)).toEqual([false, false, false]);
  });

  it("does not come back when it is removed before it is replaced", async () => {
    const element = mount();
    element.maxVolts = 24;
    element.remove();
    await settle();
    expect(element.lamp).toBeUndefined();
    expect(element.lamps).toHaveLength(1);
  });

  it("tries again with each change while it cannot make an object", () => {
    const element = new LampElement();
    element.isPossible = false;
    document.body.append(element);
    expect(element.lamp).toBeUndefined();
    element.isPossible = true;
    element.color = "red";
    expect(element.lamp?.color).toBe("red");
  });

  it("brings its children up to date after itself", () => {
    const element = mount();
    const child = new LampElement();
    child.isPossible = false;
    element.append(document.createElement("p"), child);
    child.isPossible = true;
    element[SYNC]();
    expect(child.lamp).toBeInstanceOf(Lamp);
    expect([isSyncable(child), isSyncable(document.body), isSyncable(null)]).toEqual([
      true,
      false,
      false,
    ]);
  });
});

describe("defineElements", () => {
  it("leaves the names that are taken alone", () => {
    const define = vi.fn<CustomElementRegistry["define"]>();
    class OtherElement extends HTMLElement {
      static readonly elementName = "x-other";
    }
    defineElements([LampElement, OtherElement], {
      define,
      get: (name) => (name === "x-lamp" ? LampElement : undefined),
    });
    expect(define.mock.calls).toEqual([["x-other", OtherElement]]);
  });
});

const nothing = (): void => {};

describe("the listeners of an element", () => {
  interface RingEvent extends Event {
    readonly rings: number;
  }

  class BellElement extends ObjectElement<Lamp, { ring: RingEvent; click: RingEvent }> {
    isHeard(type: string): boolean {
      return this.hasListener(type);
    }
    protected override attach(): undefined {}
    protected override detach(): void {}
    protected override announce(): void {}
  }
  customElements.define("x-bell", BellElement);

  interface GongEvent extends MouseEvent {
    readonly tone: string;
  }

  class GongElement extends ObjectElement<Lamp, { readonly click: GongEvent }> {
    protected override attach(): undefined {}
    protected override detach(): void {}
    protected override announce(): void {}
  }
  customElements.define("x-gong", GongElement);

  it("are known, as the page does not tell them", () => {
    const bell = new BellElement();
    const isHeard = () => bell.isHeard("ring");
    expect(isHeard()).toBe(false);
    bell.addEventListener("ring", nothing);
    bell.addEventListener("ring", nothing);
    expect([isHeard(), bell.isHeard("click")]).toEqual([true, false]);
    bell.addEventListener("ring", nothing, true);
    bell.removeEventListener("ring", nothing);
    expect(isHeard()).toBe(true);
    bell.removeEventListener("ring", nothing, { capture: true });
    expect(isHeard()).toBe(false);
    bell.addEventListener("ring", null);
    bell.removeEventListener("ring", null);
    expect(isHeard()).toBe(false);
  });

  it("are gone after they have been called once, or with their signal", () => {
    const bell = new BellElement();
    const once = vi.fn<(event: Event) => void>();
    bell.addEventListener("ring", once, { once: true });
    expect(bell.isHeard("ring")).toBe(true);
    bell.dispatchEvent(new Event("ring"));
    bell.dispatchEvent(new Event("ring"));
    expect(once).toHaveBeenCalledTimes(1);
    expect(bell.isHeard("ring")).toBe(false);
    const controller = new AbortController();
    bell.addEventListener("ring", nothing, { signal: controller.signal });
    expect(bell.isHeard("ring")).toBe(true);
    controller.abort();
    expect(bell.isHeard("ring")).toBe(false);
    bell.addEventListener("ring", nothing, { signal: controller.signal });
    expect(bell.isHeard("ring")).toBe(false);
  });

  it("can be a property, such as onclick", () => {
    const bell = new BellElement();
    Object.assign(bell, { onclick: nothing });
    expect(bell.isHeard("click")).toBe(true);
    Object.assign(bell, { onclick: null });
    expect(bell.isHeard("click")).toBe(false);
  });

  it("know the events of the element", () => {
    const bell = new BellElement();
    bell.addEventListener("click", (event) => expectTypeOf(event).toEqualTypeOf<RingEvent>());
    bell.addEventListener("ring", ({ rings }) => expectTypeOf(rings).toEqualTypeOf<number>());
    bell.addEventListener("keydown", (event) => expectTypeOf(event).toEqualTypeOf<KeyboardEvent>());
    bell.addEventListener("other", (event) => expectTypeOf(event).toEqualTypeOf<Event>());
    const lamp = new LampElement();
    lamp.addEventListener("click", (event) => expectTypeOf(event).toExtend<MouseEvent>());
    expect(bell.isHeard("other")).toBe(true);
  });

  it("know those of each element in a mixed list", () => {
    for (const one of [new BellElement(), new GongElement()]) {
      one.addEventListener("click", (event) => {
        expectTypeOf(event).toEqualTypeOf<RingEvent | GongEvent>();
      });
      one.addEventListener("keydown", (event) => {
        expectTypeOf(event).toEqualTypeOf<KeyboardEvent>();
      });
      // Only one of them has it, so it can be any event.
      one.addEventListener("ring", (event) => expectTypeOf(event).toEqualTypeOf<Event>());
      const listener = vi.fn<(event: RingEvent | GongEvent) => void>();
      one.addEventListener("click", listener);
      one.removeEventListener("click", listener);
      one.dispatchEvent(new Event("click"));
      expect(listener).not.toHaveBeenCalled();
    }
    for (const one of [new LampElement(), new GongElement()]) {
      one.addEventListener("click", (event) => expectTypeOf(event).toExtend<MouseEvent>());
    }
  });

  it("know those of a class in its own methods", () => {
    const heard: number[] = [];
    class SchoolBellElement extends BellElement {
      constructor() {
        super();
        this.addEventListener("ring", ({ rings }) => {
          expectTypeOf(rings).toEqualTypeOf<number>();
          heard.push(rings);
        });
      }
    }
    customElements.define("x-school-bell", SchoolBellElement);
    new SchoolBellElement().dispatchEvent(Object.assign(new Event("ring"), { rings: 3 }));
    expect(heard).toEqual([3]);
  });
});

describe("a value that an option has already", () => {
  it("does not replace the object", async () => {
    const element = mount(`max-volts="12"`);
    const { lamp } = element;
    element.maxVolts = 12;
    element.setAttribute("max-volts", "12");
    element.room = undefined;
    await settle();
    expect(element.lamp).toBe(lamp);
    element.maxVolts = 13;
    await settle();
    expect(element.lamp).not.toBe(lamp);
  });

  it("is also one of new lists and objects with the same in them", async () => {
    const element = mount();
    element.note = { at: [1, [2, 3]], of: { a: "b" } };
    await settle();
    const { lamp } = element;
    element.note = { at: [1, [2, 3]], of: { a: "b" } };
    await settle();
    expect(element.lamp).toBe(lamp);
  });

  it.each([
    [{ at: [1, [2, 4]], of: { a: "b" } }],
    [{ at: [1, [2, 3]], of: { a: "c" } }],
    [{ at: [1, [2, 3]], of: { a: "b" }, more: undefined }],
    [{ at: [1, [2, 3]], off: { a: "b" } }],
    [{ at: [1, [2, 3]], off: undefined }],
    [{ at: [1, [2, 3, 4]], of: { a: "b" } }],
    [{ at: { 0: 1, 1: [2, 3] }, of: { a: "b" } }],
    [{ at: [1], of: { a: "b" } }],
    [[1, [2, 3]]],
  ])("is not one of %j, which has something else in it", async (note) => {
    const element = mount();
    element.note = { at: [1, [2, 3]], of: { a: "b" } };
    await settle();
    const { lamp } = element;
    element.note = note;
    await settle();
    expect(element.lamp).not.toBe(lamp);
  });

  it("is not one that was changed inside", async () => {
    const inner = [2, 3];
    const note = { at: [1, inner] };
    const element = mount();
    element.note = note;
    await settle();
    let { lamp } = element;
    inner[0] = 4;
    element.note = note;
    await settle();
    expect(element.lamp).not.toBe(lamp);
    ({ lamp } = element);
    inner[0] = 5;
    element.note = { ...note };
    await settle();
    expect(element.lamp).not.toBe(lamp);

    // Deeper than it looks.
    const deep = [1];
    const nested = [[[[[[deep]]]]]];
    element.note = nested;
    await settle();
    ({ lamp } = element);
    deep[0] = 2;
    element.note = nested;
    await settle();
    expect(element.lamp).not.toBe(lamp);
  });

  it("is one again after it was taken away, or changed by the library", async () => {
    const element = mount(`level="5" dial="1"`);
    const { lamp } = element;
    if (!lamp) throw new Error("no lamp");
    element.dial = undefined;
    await settle();
    expect(element.lamp).not.toBe(lamp);
    element.dial = 1;
    expect(element.lamp?.dial).toBe(1);
  });

  it("is not an object of a class, which can have changed without a sign", async () => {
    const element = mount();
    const note = { since: new Date(0) };
    element.note = note;
    await settle();
    const { lamp } = element;
    element.note = note;
    await settle();
    expect(element.lamp).not.toBe(lamp);
  });

  it("updates the object again, unless the option is only for changes", () => {
    const element = mount(`color="red" dial="1"`);
    const { lamp } = element;
    if (!lamp) throw new Error("no lamp");
    lamp.color = "blue";
    element.color = "red";
    expect(lamp.color).toBe("red");

    lamp.dial = 7;
    element.dial = 1;
    expect(lamp.dial).toBe(7);
    element.dial = 2;
    expect(lamp.dial).toBe(2);
    expect(element.lamp).toBe(lamp);
  });
});
