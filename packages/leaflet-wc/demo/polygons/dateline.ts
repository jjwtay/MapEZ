/** Test polygons across the 180° line, to see whether they stay in one piece. */
import type { Area, Ring } from "@mapez/demo-polygons-plugin";
import type { LatLngTuple } from "leaflet";

type Box = readonly [west: number, south: number, east: number, north: number];

/** How far apart the points along a parallel are at most, so that it is round on a polar map. */
const STEP = 5;

/** The longitudes of a map that ends at 180°: 190 becomes -170. */
const jump = (lng: number): number => (lng > 180 ? lng - 360 : lng);
const goOn = (lng: number): number => lng;

function box([west, south, east, north]: Box, write: (lng: number) => number): Ring {
  const count = Math.ceil((east - west) / STEP);
  const lngs = Array.from({ length: count + 1 }, (_, i) => west + ((east - west) * i) / count);
  return [
    ...lngs.map((lng) => [write(lng), south] as const),
    ...lngs.map((_, i) => [write(lngs[count - i] ?? west), north] as const),
    [write(west), south],
  ];
}

/** @param color - As `#rrggbb`. */
const colored = (name: string, color: string, rings: readonly Ring[]): Area => ({
  name,
  fill: `${color}8c`,
  stroke: color,
  polygons: [rings],
});

export const DATELINE_AREAS: readonly Area[] = [
  colored("Written as 170 to -170, with a hole", "#ff00ff", [
    box([170, -30, 190, -18], jump),
    box([176, -27, 184, -21], jump),
  ]),
  colored("Written as 170 to 190", "#ff0000", [box([170, -14, 190, -4], goOn)]),
  colored("200° wide", "#0000ff", [box([100, 4, 300, 12], jump)]),
  colored("In the Arctic", "#ff8800", [box([165, 72, 195, 80], jump)]),
  colored("In the Antarctic", "#00dd00", [box([165, -74, 195, -66], jump)]),
];

/** Where to look at them, for the maps of the world. */
export const DATELINE_VIEW: { readonly center: LatLngTuple; readonly zoom: number } = {
  center: [-5, 180],
  zoom: 3,
};
