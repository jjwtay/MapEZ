/** The projections of the polygons demo: for Leaflet, and as proj4 definitions for the plugin. */
import { createProj4CRS } from "@mapez/leaflet-proj4";
import { EPSG3395, EPSG3857, EPSG4326, type LatLngTuple, type MapOptions } from "leaflet";

export interface DemoProjection {
  readonly title: string;
  readonly code: string;
  readonly definition: string;
  readonly crs: NonNullable<MapOptions["crs"]>;
  readonly zoom: number;
  /** Where to look at the 180° line, if not where the maps of the world do. */
  readonly dateline?: { readonly center: LatLngTuple; readonly zoom: number };
  /** What is behind the polygons, apart from the outlines of the countries. */
  readonly background?: "streets" | "satellite";
}

const POLAR_BOUNDS = [
  [-4194304, -4194304],
  [4194304, 4194304],
] as const;

function polar(code: string, definition: string) {
  return { code, definition, crs: createProj4CRS(code, { definition, bounds: POLAR_BOUNDS }) };
}

export const PROJECTIONS: readonly DemoProjection[] = [
  {
    title: "Web mercator (EPSG:3857)",
    code: "EPSG:3857",
    definition: "EPSG:3857",
    crs: EPSG3857,
    zoom: 5,
    background: "streets",
  },
  {
    title: "Latitude and longitude (EPSG:4326)",
    code: "EPSG:4326",
    definition: "EPSG:4326",
    crs: EPSG4326,
    zoom: 5,
  },
  {
    title: "World mercator (EPSG:3395)",
    code: "EPSG:3395",
    definition: "+proj=merc +lon_0=0 +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs",
    crs: EPSG3395,
    zoom: 5,
  },
  {
    title: "Arctic (EPSG:3413)",
    ...polar(
      "EPSG:3413",
      "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs",
    ),
    zoom: 2,
    dateline: { center: [76, 180], zoom: 4 },
    background: "satellite",
  },
  {
    title: "Antarctic (EPSG:3031)",
    ...polar(
      "EPSG:3031",
      "+proj=stere +lat_0=-90 +lat_ts=-71 +lon_0=0 +datum=WGS84 +units=m +no_defs",
    ),
    zoom: 2,
    dateline: { center: [-70, 180], zoom: 4 },
    background: "satellite",
  },
];
