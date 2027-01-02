import { AttributionControl, type Control, type LeafletMap, ZoomControl } from "leaflet";

/**
 * How to reach a control that a Leaflet map has on its own. These are methods, so that the element of
 * any control is a `ControlElement`.
 */
interface OwnControlAccess<T extends Control> {
  /** Creates the control of the map. */
  create(): T;
  /** Reads it from the map. */
  read(map: LeafletMap): T | undefined;
  /** Writes it to the map. */
  write(map: LeafletMap, control: T | undefined): void;
  /** Whether the options of the map ask for it. */
  isWanted(map: LeafletMap): boolean;
}

/**
 * A control that a Leaflet map has on its own, such as the one for its zoom. An element for it takes
 * its place, and the map has its own again when the last of these elements is gone.
 */
export class OwnControl<T extends Control> {
  readonly #access: OwnControlAccess<T>;
  /** The controls of the elements on a map. The last one is the map's. */
  readonly #ofElements = new WeakMap<LeafletMap, readonly T[]>();

  constructor(access: OwnControlAccess<T>) {
    this.#access = access;
  }

  /** Brings the map's own control up to date with the options of the map, and with the elements. */
  update(map: LeafletMap): void {
    const access = this.#access;
    const replacement = this.#ofElements.get(map)?.at(-1);
    const current = access.read(map);
    if (replacement) {
      access.write(map, replacement);
    } else if (!access.isWanted(map)) {
      current?.remove();
      access.write(map, undefined);
    } else if (!current) {
      const own = access.create();
      access.write(map, own);
      map.addControl(own);
      toCorner(own);
    }
  }

  /** Gives the place of the map's own control to that of an element, before it is on the map. */
  replace(map: LeafletMap, control: T): void {
    const others = this.#ofElements.get(map) ?? [];
    if (others.length === 0) {
      this.#access.read(map)?.remove();
    }
    this.#ofElements.set(map, [...others, control]);
    this.update(map);
  }

  /** Gives the place back, after the control of an element has left the map. */
  restore(map: LeafletMap, control: T): void {
    const others = this.#ofElements.get(map) ?? [];
    this.#ofElements.set(
      map,
      others.filter((other) => other !== control),
    );
    this.#access.write(map, undefined);
    // A map that was removed has no panes, and needs no controls.
    if (map.getPane("mapPane")) {
      this.update(map);
    }
  }
}

/** Puts a control the closest to the corner, where a new map has its own controls. */
function toCorner(control: Control): void {
  const container = control.getContainer();
  const corner = container?.parentElement;
  if (container && control.getPosition().startsWith("top")) {
    corner?.prepend(container);
  } else if (container) {
    corner?.append(container);
  }
}

export const ownZoomControl: OwnControl<ZoomControl> = new OwnControl({
  create: () => new ZoomControl(),
  read: (map) => map.zoomControl,
  write: (map, control) => {
    map.zoomControl = control;
  },
  isWanted: (map) => map.options.zoomControl,
});

export const ownAttributionControl: OwnControl<AttributionControl> = new OwnControl({
  create: () => new AttributionControl(),
  read: (map) => map.attributionControl,
  write: (map, control) => {
    map.attributionControl = control;
  },
  isWanted: (map) => map.options.attributionControl,
});
