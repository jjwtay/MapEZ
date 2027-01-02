# @mapez/interactions

## 0.5.0

### Minor Changes

- a32157c: `<cesium-map>` and its layers have the events of the globe:

  - **The events of the map** say where on the globe they are, with `latlng`, `cartesian` and `containerPoint`. This works with a `Viewer` of your own too.
  - **Layers have `hitTest`,** and get `event.hit`, as in `@mapez/leaflet-wc`. The topmost layer with a hit gets the event, also when it has to ask a server first. The others do not hear of it.
  - **`interactionsOf(viewer)`** of the new module `@mapez/cesium-wc/interactions` adds layers of your app: canvases over the globe, entities and other things in the scene, and imagery.
  - **`LayerElement`** is the base class for elements of other layers.

  `@mapez/interactions` has `dispatchOn`, `handlersFor` and `askOnClick` for layers that are elements, and an adapter can go by the event for the order of the layers. `ObjectElement` of `@mapez/element-core` knows the types of its events, and whether somebody listens.

- efe454a: The new package `@mapez/interactions` has the rules of `@mapez/leaflet-wc/interactions` for any map library: the topmost layer with a hit gets the event, slow servers are waited for, and the map gets what nobody wants. An adapter says where an event is on the map, and which layer is above which. `@mapez/leaflet-wc` uses it.

### Patch Changes

- @mapez/mapi@0.5.0
