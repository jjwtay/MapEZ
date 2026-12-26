/** The projections of the demo, and places to check them by. */
import type { LatLngTuple } from "leaflet";
import type { Proj4CRSOptions } from "../src/index.js";

export interface DemoProjection {
  readonly title: string;
  readonly code: string;
  readonly options: Proj4CRSOptions;
  readonly center: LatLngTuple;
  /** Capes, which have to be on the coast of the map behind them. */
  readonly capes: Readonly<Record<string, LatLngTuple>>;
  /** The latitude of a ring around the pole. */
  readonly ring: number;
  /** An area across the 180° line. */
  readonly across: readonly LatLngTuple[];
}

const bounds = [
  [-4194304, -4194304],
  [4194304, 4194304],
] as const;

export const PROJECTIONS: readonly DemoProjection[] = [
  {
    title: "Arctic (EPSG:3413)",
    code: "EPSG:3413",
    options: {
      definition: "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs",
      bounds,
    },
    center: [90, 0],
    capes: {
      "Cape Farewell": [59.77, -43.9],
      Reykjanes: [63.8, -22.7],
      "North Cape": [71.17, 25.78],
      "Point Barrow": [71.39, -156.48],
    },
    ring: 80,
    across: [
      [70, 170],
      [70, 190],
      [75, 190],
      [75, 170],
    ],
  },
  {
    title: "Antarctic (EPSG:3031)",
    code: "EPSG:3031",
    options: {
      definition: "+proj=stere +lat_0=-90 +lat_ts=-71 +lon_0=0 +datum=WGS84 +units=m +no_defs",
      bounds,
    },
    center: [-90, 0],
    capes: {
      "Prime Head": [-63.2, -57.3],
      "Cape Adare": [-71.28, 170.23],
      "Cape Horn": [-55.98, -67.27],
    },
    ring: -80,
    across: [
      [-70, 170],
      [-70, -170],
      [-65, -170],
      [-65, 170],
    ],
  },
];
