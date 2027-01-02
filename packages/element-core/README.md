# @mapez/element-core

The base of our web components for map libraries: options that are both attributes and properties, and an object of a library that lives as long as its element. It knows no map library.

It is for those who write elements for a library that we have no package for. For Leaflet and CesiumJS, [`@mapez/leaflet-wc`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc) and [`@mapez/cesium-wc`](https://jjwtay.github.io/MapEZ/packages/cesium-wc) are ready to use.

## Install

```sh
npm install @mapez/element-core
```

## Write an element

`ObjectElement` is the base class. `attach` makes the object, `detach` removes it, and `announce` tells of it. `defineOptions` says what the options are. This element plays a sound:

```ts
import {
  defineElements,
  defineOptions,
  ObjectElement,
  parseBoolean,
  parseNumber,
  parseString,
} from "@mapez/element-core";

class SoundElement extends ObjectElement<HTMLAudioElement> {
  static readonly elementName: string = "x-sound";

  declare url: string | undefined;
  declare volume: number | undefined;
  declare loop: boolean | undefined;

  static {
    defineOptions<SoundElement, HTMLAudioElement>(this, {
      // Without `update`, a change makes a new object.
      url: { parse: parseString },
      volume: {
        parse: parseNumber,
        update: (audio, volume) => void (audio.volume = volume),
        reset: (audio) => void (audio.volume = 1),
      },
      loop: { parse: parseBoolean, update: (audio, loop) => void (audio.loop = loop) },
    });
  }

  protected override attach(): HTMLAudioElement | undefined {
    if (this.url === undefined) {
      return undefined; // Tried again with the next option that is set.
    }
    return Object.assign(new Audio(this.url), {
      volume: this.volume ?? 1,
      loop: this.loop ?? false,
    });
  }

  protected override detach(audio: HTMLAudioElement): void {
    audio.pause();
  }

  protected override announce(audio: HTMLAudioElement): void {
    this.dispatchEvent(new CustomEvent("sound-ready", { detail: audio }));
  }
}

defineElements([SoundElement]);
```

| Of an option  | What it does                                                                                      | Without it                    |
| ------------- | ------------------------------------------------------------------------------------------------- | ----------------------------- |
| `parse`       | Reads the attribute. `undefined` means that it is wrong, which the console says                   | There is only a property      |
| `attribute`   | The name of the attribute                                                                         | The property, in `kebab-case` |
| `option`      | The name in `objectOptions()`, with the options for the library. `false` leaves it out            | The name of the property      |
| `update`      | Changes the object when the option is set                                                         | The object is replaced        |
| `onlyChanges` | Calls `update` only for a value that differs from the last one, as where the same one loads again | It is called each time        |
| `reset`       | Changes the object back when the option is unset                                                  | The object is replaced        |
| `read`        | Reads what the object has now, such as the place of a map. It is kept for the next object         | The value that was set        |

- **The object is there while the element is on the page.** Protected `object` is the object itself. `attach` is tried again when an option is set, until it gives an object.
- **Several changes at once replace it once,** after the running code. The value that the option has does not replace it, also as a new list or object with the same in it. An object of a class always does.
- **A parent updates its children** with `syncChildren(this)` in `afterSync`, such as the layers of a map. `isCurrent` says whether an object still fits where its element is.
- **The events are typed** by the second type parameter, such as `ObjectElement<Lamp, { ring: RingEvent }>`. In a list of different elements, an event has the types of all of them. `EventsOf<E>` has all events of an element by name. Protected `hasListener("ring")` says whether somebody listens at the moment, also with `onring`.
- **Children can be shown somewhere else,** such as in a popup over the map. Call `defineContent(this)` in a static block of the class. Then `takeContent(this)` in `attach` gives an element with the children, and `returnContent(this)` in `detach` brings them back. Until then, `replaceChildren`, `textContent`, `innerHTML`, `removeChild` and the like of the element change them where they are, so React can too.
- **The parsers** read numbers, places, bounds, lists and JSON. They give `undefined` for anything else.
