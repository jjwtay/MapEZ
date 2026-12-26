import { type CRS, LatLng, type LatLngExpression } from "leaflet";

/** How much a latitude can change on the way to the projection and back, in degrees. */
const TOLERANCE = 1e-6;

/** Whether a place is on the map of a CRS. */
function isOn(crs: typeof CRS, center: LatLng): boolean {
  const place = crs.wrapLatLng(center);
  const point = crs.project(place);
  // Some projections move a place that they do not have to the edge, such as web mercator.
  return (
    crs.projection.bounds.contains(point) &&
    Math.abs(crs.unproject(point).lat - place.lat) < TOLERANCE
  );
}

/**
 * Where to center a map whose CRS changed.
 *
 * @returns The center it had, or the middle of the map of the CRS if that does not have it.
 */
export function centerOn(crs: typeof CRS, center: LatLngExpression): LatLng {
  const old = new LatLng(center);
  return crs.infinite || isOn(crs, old) ? old : crs.unproject(crs.projection.bounds.getCenter());
}
