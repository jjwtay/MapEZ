# @mapez/interactions

Gives each event of a map to the topmost layer that has something there, and to no other. Layers can ask a server before they answer. It knows no map library: a small adapter says how one works.

It is for those who write layers for a map library that we have no package for. For Leaflet and CesiumJS, [`@mapez/leaflet-wc/interactions`](https://jjwtay.github.io/MapEZ/packages/leaflet-wc#layers-of-your-own-that-share-clicks) and [`@mapez/cesium-wc/interactions`](https://jjwtay.github.io/MapEZ/packages/cesium-wc#layers-of-your-app) are ready to use.

## Install

```sh
npm install @mapez/interactions
```

## Say how the map library works

`interactionsFor` gives the registry of a map. Its adapter says where an event is, and which layer is above which. As an example, this short one is for a canvas over CesiumJS:

```ts
import { type EventPosition, fromTop, interactionsFor } from "@mapez/interactions";
import { Cartesian2, Cartesian3, type Scene, SceneTransforms, type Viewer } from "cesium";

interface GlobePosition extends EventPosition {
  /** Where the event is on the globe, or `undefined` in the sky. */
  readonly position: Cartesian3 | undefined;
}

function positionAt(scene: Scene, x: number, y: number): Cartesian3 | undefined {
  const ray = scene.camera.getPickRay(new Cartesian2(x, y));
  return ray && scene.globe.pick(ray, scene);
}

export const interactionsOf = (viewer: Viewer) =>
  interactionsFor(viewer, () => {
    const { container, scene } = viewer;
    return {
      container: container as HTMLElement,
      positionOf(originalEvent): GlobePosition {
        const { left, top } = scene.canvas.getBoundingClientRect();
        const [x, y] = [originalEvent.clientX - left, originalEvent.clientY - top];
        return { containerPoint: { x, y }, originalEvent, position: positionAt(scene, x, y) };
      },
      fromTop: (items, placeOf) => fromTop(items, placeOf, container),
      isStillAt({ position, containerPoint: { x, y } }) {
        const now = position && SceneTransforms.worldToWindowCoordinates(scene, position);
        return !now || Math.hypot(now.x - x, now.y - y) < 1;
      },
      isReady: () => !viewer.isDestroyed(),
      isAboveLayers: (target) => target.closest("button, a") !== null,
      // CesiumJS zooms to where it has seen the pointer last.
      needs: ({ type }) => type === "pointermove",
    };
  });
```

| Of the adapter      | What it says                                                                                 | Without it             |
| ------------------- | -------------------------------------------------------------------------------------------- | ---------------------- |
| `container`         | The element with the map. The library has to listen to an element inside, or not `capture`   |                        |
| `positionOf`        | Where an event is. Add what your library has, such as degrees. Layers get all of it          |                        |
| `fromTop`           | The order of the layers at an event. The function `fromTop` does it for elements on the page |                        |
| `isStillAt`         | Whether a place is still where it was, after an event has waited for a server                |                        |
| `isReady`           | Whether the map can say where an event is                                                    | It always can          |
| `isAboveLayers`     | Whether an element is above all layers, such as a button                                     | None is                |
| `ownAt`             | What the library itself has drawn at an event, such as a marker. Layers below it get nothing | There is nothing       |
| `endsDrag`          | Whether a click or menu is only the end of a drag                                            | When the pointer moved |
| `needs`             | Whether the library has to get an event also when a layer has it                             | It gets none of them   |
| `makesDoubleClicks` | Whether the library makes a double click of two taps itself, in browsers that do not         | The registry makes it  |
| `onRemove`          | Calls a function when the map is removed                                                     | It only asks `isReady` |

CesiumJS makes its clicks from `pointerdown` and `pointerup`. So a `ScreenSpaceEventHandler` still gets a `LEFT_CLICK` where a layer has a hit. Listen to `click` of the container in its place.

## Add layers

```ts
const registration = interactionsOf(viewer).add({
  element: canvas,
  hitTest: (point) => aircraft.find((one) => one.isAt(point)),
  on: {
    click: ({ hit, position }) => open(hit, position),
  },
});

// When the layer leaves the map:
registration.remove();
```

- **The layers are asked from top to bottom.** The first one with a hit gets the event. Those below do not, and neither does the map library. `event.passOn()` lets the event go on.
- **Without a hit,** the library gets the browser's event as if there were no registry.
- **The events** are `click`, `dblclick`, `contextmenu`, `pointerdown`, `pointerup`, `pointerover`, `pointermove` and `pointerout`. A layer is asked only for those that it has a handler for. The map can still be dragged from a hit, unless the layer takes `pointerdown`.
- **Layers that ask a server** give a promise for `click` and `contextmenu`. After `yieldAfter` (500 ms), a layer below can have the event. After `giveUpAfter` (1000 ms), there is no hit. Set both for a layer, or for the map as the third argument of `interactionsFor`.
- **There is one registry for a map,** also when modules bring several copies of this library.

What needs a place among the layers is up to the adapter. Here it is an `element`. It can also be something else, such as the index of an imagery layer: `fromTop` of the adapter gets what each layer was added with.

## Layers that are elements

These help a layer that is an element of your own, such as a web component:

```ts
const registration = interactionsOf(viewer).add({
  element: canvas,
  hitTest: (point, { type, signal }) => askOnClick(type, () => askYourServer(point, signal)),
  on: handlersFor(
    (type) => isListening(element, type),
    ({ type, originalEvent, hit, passOn }) =>
      dispatchOn(element, type, originalEvent, { hit, passOn }),
  ),
});
```

- **`handlersFor`** has a handler for each event that somebody listens to at the moment. The layer is not asked for the others.
- **`askOnClick`** asks a server for `click` and `contextmenu` only. An empty list is no hit.
- **`dispatchOn`** tells the element with a copy of the browser's event that does not bubble. What listeners do with the copy, such as `preventDefault()`, counts for the original too.
- **`copyEvent`** only makes the copy.
