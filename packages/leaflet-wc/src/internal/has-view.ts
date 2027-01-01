import type { Map as LeafletMap } from "leaflet";

/** Whether the map has a view yet: Leaflet throws for most calls until it does. */
export function hasView(map: LeafletMap): boolean {
  try {
    map.getCenter();
    return true;
  } catch {
    return false;
  }
}
