import { Bounds, LatLng, LatLngBounds, type LatLngExpression, type LeafletMap } from "leaflet";

/** How far Leaflet moves what a map shows in one direction, to keep it between two limits. */
const shift = (toLow: number, toHigh: number): number =>
  toLow > toHigh
    ? Math.round(toLow + toHigh) / 2
    : Math.max(0, Math.ceil(toLow)) - Math.max(0, Math.floor(-toHigh));

/** The center that a map takes for another one, which `maxBounds` can forbid. */
function allowedCenter(map: LeafletMap, center: LatLngExpression): LatLngExpression {
  const { maxBounds } = map.options;
  if (!maxBounds) {
    return center;
  }
  const limits = new LatLngBounds(maxBounds);
  const box = new Bounds(
    [
      limits.getNorthWest(),
      limits.getNorthEast(),
      limits.getSouthEast(),
      limits.getSouthWest(),
    ].map((corner) => map.project(corner)),
  );
  const middle = map.project(center);
  const half = map.getSize().divideBy(2);
  const low = box.min?.subtract(middle.subtract(half));
  const high = box.max?.subtract(middle.add(half));
  if (!low || !high) {
    return center;
  }
  const [x, y] = [shift(low.x, high.x), shift(low.y, high.y)];
  // As Leaflet does it, so that it ends.
  return Math.abs(x) <= 1 && Math.abs(y) <= 1 ? center : map.unproject(middle.add([x, y]));
}

/**
 * Whether a map would not move for a center. Leaflet fires `moveend` for it all the same, which
 * never ends when a page sets the center there.
 *
 * @param map - The map, which has a view.
 * @param center - The center to set.
 */
export function isCenteredOn(map: LeafletMap, center: LatLngExpression): boolean {
  const { x, y } = map
    .latLngToContainerPoint(allowedCenter(map, center))
    .subtract(map.getSize().divideBy(2))
    .round();
  return x === 0 && y === 0;
}

/**
 * Whether a map has the zoom that it would take for another one, by its limits and steps.
 *
 * @param map - The map, which has a view.
 * @param zoom - The zoom to set.
 */
export function isZoomedTo(map: LeafletMap, zoom: number): boolean {
  const { zoomSnap } = map.options;
  const step = zoomSnap ? Math.round(zoom / zoomSnap) * zoomSnap : zoom;
  return map.getZoom() === Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), step));
}

/** A layer that is at one place. */
interface PlacedLayer {
  getLatLng(): LatLng | undefined;
  setLatLng(latLng: LatLngExpression): unknown;
}

/**
 * Moves a layer. If it is there already, it is only drawn, since a page can have changed the place
 * that the layer has. Leaflet would fire `move`, which never ends when a page sets the place there.
 *
 * @param layer - The layer.
 * @param latLng - Where to.
 * @param draw - Draws the layer where it is.
 */
export function moveTo(layer: PlacedLayer, latLng: LatLngExpression, draw: () => void): void {
  const before = layer.getLatLng();
  const { lat, lng, alt } = new LatLng(latLng);
  if (before?.lat === lat && before.lng === lng && before.alt === alt) {
    draw();
  } else {
    layer.setLatLng(latLng);
  }
}
