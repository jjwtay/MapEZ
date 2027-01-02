import type { LatLngTuple } from "@mapez/element-core";
import type { LatLngAlt } from "@mapez/mapi";

/**
 * A place, as `[lat, lng]` or `{ lat, lng }` in degrees. It is on the ground, unless it has a height in
 * meters above the ellipsoid, as a third number or as `alt`.
 */
export type Place = Readonly<LatLngTuple> | LatLngAlt;

const isTuple = (place: Place): place is Readonly<LatLngTuple> => Array.isArray(place);

export function placeOf(place: Place): LatLngAlt {
  if (!isTuple(place)) {
    return place;
  }
  const [lat, lng, alt] = place;
  return alt === undefined ? { lat, lng } : { lat, lng, alt };
}
