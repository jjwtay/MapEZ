import proj4 from "proj4";

/**
 * Systems that proj4 does not know by their code, with the definitions of
 * https://epsg.io, or the code that proj4 has for the same system.
 */
const DEFINITIONS: ReadonlyMap<string, string> = new Map([
  ["CRS:84", "EPSG:4326"],
  ["EPSG:102100", "EPSG:3857"],
  // Mercator, and with the Pacific in the middle.
  ["EPSG:3395", "+proj=merc +lon_0=0 +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"],
  ["EPSG:3832", "+proj=merc +lon_0=150 +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"],
  // The poles: as EPSG:5041 and EPSG:5042, whose axes only have another order in OGC services.
  [
    "EPSG:32661",
    "+proj=stere +lat_0=90 +lon_0=0 +k=0.994 +x_0=2000000 +y_0=2000000 +datum=WGS84 +units=m",
  ],
  [
    "EPSG:32761",
    "+proj=stere +lat_0=-90 +lon_0=0 +k=0.994 +x_0=2000000 +y_0=2000000 +datum=WGS84 +units=m",
  ],
  // The Arctic and the Antarctic.
  ["EPSG:3413", "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +x_0=0 +y_0=0 +datum=WGS84 +units=m"],
  ["EPSG:3031", "+proj=stere +lat_0=-90 +lat_ts=-71 +lon_0=0 +x_0=0 +y_0=0 +datum=WGS84 +units=m"],
  ["EPSG:3995", "+proj=stere +lat_0=90 +lat_ts=71 +lon_0=0 +x_0=0 +y_0=0 +datum=WGS84 +units=m"],
  // The USA, Canada and Europe.
  [
    "EPSG:5070",
    "+proj=aea +lat_0=23 +lon_0=-96 +lat_1=29.5 +lat_2=45.5 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m",
  ],
  [
    "EPSG:3978",
    "+proj=lcc +lat_0=49 +lon_0=-95 +lat_1=49 +lat_2=77 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m",
  ],
  [
    "EPSG:3035",
    "+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m",
  ],
]);

/**
 * What to give proj4 for a definition: that of a system in the list above, and
 * all others as they are. They are not registered with proj4, which would
 * change it for everyone else who uses it. What an application has registered
 * itself goes first.
 */
export function definitionFor(definition: string): string {
  const known = DEFINITIONS.get(definition);
  return known === undefined || proj4.defs(definition) ? definition : known;
}
