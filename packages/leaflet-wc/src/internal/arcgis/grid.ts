import { LatLng, type LatLngExpression, type LeafletMap, type Point } from "leaflet";
import { crsOf, gridAt } from "../map-grid.js";

/** The number that ArcGIS has for the reference system of a map. */
export function wkidOfMap(map: LeafletMap): number {
  const { code } = map.options.crs ?? {};
  const wkid = Number(/^EPSG:(\d+)$/.exec(code ?? "")?.[1]);
  if (Number.isNaN(wkid)) {
    throw new Error("The ArcGIS layer needs a map whose CRS has an EPSG code");
  }
  return wkid;
}

/** A place in the reference system of the map. */
export const projectedPlace = (map: LeafletMap, latLng: LatLngExpression): Point =>
  crsOf(map).project(new LatLng(latLng));

/** How many inches there are in a meter, as ArcGIS counts them. */
const INCHES = 39.37;
/** How long a degree is at the equator, in meters. */
const DEGREE = 111_319.49079327358;

/** The scale that ArcGIS shows layers by, such as 50000 for 1:50000. */
export function scaleAt(map: LeafletMap, zoom: number): number {
  // In degrees, one to the east is 1.
  const isInDegrees = Math.abs(projectedPlace(map, [0, 1]).x - 1) < 0.01;
  return gridAt(crsOf(map), zoom).resolution * (isInDegrees ? DEGREE : 1) * 96 * INCHES;
}
