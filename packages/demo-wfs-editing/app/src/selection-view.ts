/** Draws the selected feature with elements of leaflet-wc: its outline, and handles to drag. */
import { MarkerElement, type PaneElement, PolygonElement } from "@mapez/leaflet-wc";
import { DivIcon, type LeafletMap } from "leaflet";
import {
  type Box,
  cornersIn,
  type Geometry,
  moveCorner,
  type Position,
  toLatLngs,
} from "./geometry.js";

/** More handles than this are too close to each other to use. */
const MOST_HANDLES = 150;
/** Five decimals of a degree are about a meter. */
const round = (degrees: number): number => Math.round(degrees * 1e5) / 1e5;

const icon = new DivIcon({ className: "handle", iconSize: [14, 14] });

/** What is on the map, in degrees. */
export function boxOf(map: LeafletMap): Box {
  const bounds = map.getBounds();
  return [
    Math.max(-180, bounds.getWest()),
    Math.max(-90, bounds.getSouth()),
    Math.min(180, bounds.getEast()),
    Math.min(90, bounds.getNorth()),
  ];
}

export class SelectionView {
  readonly #pane: PaneElement;
  readonly #onMove: (from: Position, to: Position) => void;
  readonly #outline = new PolygonElement();

  /** @param onMove - Is called once at the end of a drag. */
  constructor(pane: PaneElement, onMove: (from: Position, to: Position) => void) {
    this.#pane = pane;
    this.#onMove = onMove;
    this.#outline.color = "#e63946";
    this.#outline.weight = 3;
    this.#outline.fill = false;
    this.#outline.interactive = false;
  }

  /**
   * Draws a feature, or nothing.
   *
   * @returns Whether it has handles. A shape with too many corners on the map has none.
   */
  show(geometry: Geometry | null | undefined, map: LeafletMap): boolean {
    if (!geometry) {
      this.#pane.replaceChildren();
      return false;
    }
    const corners = cornersIn(geometry, boxOf(map));
    const handles = corners.length > MOST_HANDLES ? [] : corners;
    this.#drawOutline(geometry);
    this.#pane.replaceChildren(
      ...(geometry.type === "Point" ? [] : [this.#outline]),
      ...handles.map((corner) => this.#handle(geometry, corner)),
    );
    return handles.length > 0;
  }

  #drawOutline(geometry: Geometry): void {
    if (geometry.type === "Polygon") {
      this.#outline.latLngs = toLatLngs([geometry.coordinates]);
    } else if (geometry.type === "MultiPolygon") {
      this.#outline.latLngs = toLatLngs(geometry.coordinates);
    }
  }

  #handle(geometry: Geometry, corner: Position): HTMLElement {
    const [x = 0, y = 0] = corner;
    const handle = new MarkerElement();
    handle.icon = icon;
    handle.leafletDraggable = true;
    handle.latLng = [y, x];
    handle.addEventListener("leaflet-ready", () => {
      const marker = handle.leaflet;
      const place = (): Position => {
        const { lat = y, lng = x } = marker?.getLatLng() ?? {};
        return [round(lng), round(lat)];
      };
      // The page draws the outline while it is dragged. The worker only hears of the end.
      marker?.on("drag", () => this.#drawOutline(moveCorner(geometry, corner, place())));
      marker?.on("dragend", () => this.#onMove(corner, place()));
    });
    return handle;
  }
}
