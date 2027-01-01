import type { MapScale } from "@mapez/arcgis-client";
import { metersPerUnit } from "@mapez/client-core";
import { LatLng, type LeafletMap } from "leaflet";
import { crsOf, gridAt } from "../map-grid.js";

/** The name of the reference system of a map. */
export const crsNameOf = (map: LeafletMap): string => crsOf(map).code ?? "";

/** How large a map shows the world at a zoom. */
export function scaleAt(map: LeafletMap, zoom: number): MapScale {
  const crs = crsOf(map);
  // In degrees, one to the east is 1, whatever the name of the system.
  const isInDegrees = Math.abs(crs.project(new LatLng(0, 1)).x - 1) < 0.01;
  return {
    crs: crsNameOf(map),
    resolution: gridAt(crs, zoom).resolution,
    metersPerUnit: isInDegrees ? metersPerUnit("EPSG:4326") : 1,
  };
}
