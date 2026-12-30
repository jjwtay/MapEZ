import { type CircleEdge, cutArea, type MapEdge } from "@mapez/geometry";
import { describe, expect, expectTypeOf, it } from "vitest";
import { Proj4Projection } from "../src/index.js";

type Position = readonly [lng: number, lat: number];

const RADIANS = Math.PI / 180;

/** How many meters a degree of the earth has, about. */
const DEGREE = 111_195;

const edgeOf = (definition: string): MapEdge | undefined => new Proj4Projection(definition).edge;

function circleOf(definition: string): CircleEdge {
  const edge = edgeOf(definition);
  if (edge?.type !== "circle") {
    throw new Error(`no circle for ${definition}`);
  }
  return edge;
}

/** The degrees between two places. */
function distance([aLng, aLat]: Position, [bLng, bLat]: Position): number {
  const s =
    Math.sin(((bLat - aLat) * RADIANS) / 2) ** 2 +
    Math.cos(aLat * RADIANS) *
      Math.cos(bLat * RADIANS) *
      Math.sin(((bLng - aLng) * RADIANS) / 2) ** 2;
  return (2 * Math.atan2(Math.sqrt(s), Math.sqrt(Math.max(0, 1 - s)))) / RADIANS;
}

/** Numbers that are the same each time. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Positions with at most a degree between them, straight in degrees. */
const dense = (ring: readonly Position[]): readonly Position[] =>
  ring.flatMap(([lng, lat], i): readonly Position[] => {
    const [toLng, toLat] = ring[i + 1] ?? [lng, lat];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toLng - lng), Math.abs(toLat - lat))));
    return Array.from({ length: steps }, (_, step): Position => [
      lng + ((toLng - lng) * step) / steps,
      lat + ((toLat - lat) * step) / steps,
    ]);
  });

const box = (west: number, south: number, east: number, north: number): readonly Position[] => [
  [west, south],
  [(west + east) / 2, south],
  [east, south],
  [east, north],
  [(west + east) / 2, north],
  [west, north],
  [west, south],
];

/** A ring around the earth. */
const parallel = (lat: number): readonly Position[] =>
  Array.from({ length: 13 }, (_, i): Position => [30 * i - 180, lat]);

/** Cuts an area at the edge of a projection, and gives the rings of all parts. */
function cutFor(projection: Proj4Projection, ring: readonly Position[]) {
  const { edge } = projection;
  if (edge === undefined) {
    throw new Error("no edge");
  }
  return cutArea({ lngLats: ring.flat(), ringEnds: [ring.length] }, edge).map(
    ({ lngLats, ringEnds }) =>
      Array.from(ringEnds, (end, i) => {
        const positions: Position[] = [];
        for (let at = ringEnds[i - 1] ?? 0; at < end; at += 1) {
          positions.push([lngLats[2 * at] ?? 0, lngLats[2 * at + 1] ?? 0]);
        }
        return dense(positions);
      }),
  );
}

const DEFINITIONS = {
  "transverse Mercator": "+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996 +x_0=400000 +ellps=airy",
  "transverse Mercator of a sphere": "+proj=tmerc +lat_0=0 +lon_0=9 +R=6371000",
  UTM: "+proj=utm +zone=33 +datum=WGS84",
  "UTM in the south": "+proj=utm +zone=56 +south +datum=WGS84",
  orthographic: "+proj=ortho +lat_0=40 +lon_0=-100 +R=6371000",
  gnomonic: "+proj=gnom +lat_0=40 +lon_0=-100 +R=6371000",
  geostationary: "+proj=geos +h=35785831 +lon_0=140.7 +sweep=y +datum=WGS84",
  "tilted perspective": "+proj=tpers +h=5500000 +lat_0=40 +lon_0=-80 +tilt=30 +azi=20 +R=6371000",
  "azimuthal of equal area":
    "+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80",
  "polar stereographic": "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84",
  "polar stereographic in the south": "+proj=stere +lat_0=-90 +lat_ts=-71 +lon_0=0 +datum=WGS84",
  "oblique stereographic": "+proj=sterea +lat_0=52.156 +lon_0=5.3876 +k=0.9999079 +ellps=bessel",
  "azimuthal equidistant": "+proj=aeqd +lat_0=45 +lon_0=-75 +datum=WGS84",
  Cassini: "+proj=cass +lat_0=31.734 +lon_0=35.212 +a=6378300.789 +b=6356566.435",
  polyconic: "+proj=poly +lat_0=0 +lon_0=-54 +x_0=5000000 +y_0=10000000 +ellps=GRS80",
  "oblique Mercator":
    "+proj=omerc +lat_0=4 +lonc=102.25 +alpha=323.0257964666666 +k=0.99984 +no_uoff +gamma=323.1301023611111 +ellps=GRS80",
  "Swiss oblique Mercator": "+proj=somerc +lat_0=46.9524 +lon_0=7.4396 +x_0=2600000 +ellps=bessel",
  "rotated pole": "+proj=ob_tran +o_proj=longlat +o_lat_p=39.25 +o_lon_p=0 +lon_0=18 +R=6371000",
  "conformal conic": "+proj=lcc +lat_1=33 +lat_2=45 +lat_0=39 +lon_0=-96 +datum=WGS84",
  "conformal conic in feet":
    "+proj=lcc +lat_1=33 +lat_2=45 +lat_0=39 +lon_0=-96 +datum=WGS84 +units=us-ft",
  "conformal conic in the south":
    "+proj=lcc +lat_1=-18 +lat_2=-36 +lat_0=0 +lon_0=134 +ellps=GRS80",
  "conformal conic of another datum":
    "+proj=lcc +lat_1=49 +lat_2=46 +lat_0=47.5 +lon_0=13.33333333333333 +ellps=bessel +towgs84=577.326,90.129,463.919,5.137,1.474,5.297,2.4232",
  "conic of equal area": "+proj=aea +lat_1=29.5 +lat_2=45.5 +lat_0=23 +lon_0=-96 +datum=NAD83",
  "equidistant conic": "+proj=eqdc +lat_1=20 +lat_2=60 +lat_0=40 +lon_0=-96 +datum=NAD83",
  Bonne: "+proj=bonne +lat_1=45 +lon_0=2 +R=6371000",
  "Van der Grinten": "+proj=vandg +lon_0=0 +R=6371000",
  Mollweide: "+proj=moll +lon_0=10 +datum=WGS84",
  "Mollweide of another datum": "+proj=moll +lon_0=10 +ellps=intl +towgs84=-87,-98,-121",
} as const;

const ALL = Object.entries(DEFINITIONS);

describe("Proj4Projection.edge", () => {
  it("is an edge that shapes can be cut at", () => {
    expectTypeOf<Proj4Projection["edge"]>().toEqualTypeOf<MapEdge | undefined>();
  });

  it.each([
    ["EPSG:4326", 180],
    ["EPSG:3857", 180],
    ["EPSG:3832", -30],
    ["+proj=moll +lon_0=-100 +datum=WGS84", 80],
    ["+proj=longlat +datum=WGS84 +pm=10", -170],
    ["+proj=lcc +lat_1=33 +lat_2=45 +lat_0=39 +lon_0=-96 +datum=WGS84", 84],
    ["EPSG:5070", 84],
    ["+proj=eqdc +lat_1=20 +lat_2=60 +lat_0=40 +lon_0=100 +datum=WGS84", -80],
    ["+proj=bonne +lat_1=45 +lon_0=2 +R=6371000", -178],
    ["+proj=vandg +lon_0=0 +R=6371000", 180],
  ])("of %s is the meridian opposite of its middle", (definition, longitude) => {
    const edge = edgeOf(definition);
    expect(edge).toEqual({ type: "meridian", longitude: expect.closeTo(longitude, 9) });
  });

  it.each([
    ["+proj=ortho +lat_0=40 +lon_0=-100 +R=6371000", -100, 40, 89, 90],
    ["+proj=gnom +lat_0=-20 +lon_0=170 +R=6371000", 170, -20, 75, 90],
    ["+proj=geos +h=35785831 +lon_0=140.7 +sweep=y +datum=WGS84", 140.7, 0, 80, 81.4],
    ["+proj=tpers +h=5500000 +lat_0=40 +lon_0=-80 +R=6371000", -80, 40, 57, 57.6],
    [
      "+proj=sterea +lat_0=52.15616 +lon_0=5.38764 +k=0.9999079 +ellps=bessel",
      5.38764,
      52.15616,
      150,
      170,
    ],
    ["EPSG:3035", 10, 52, 170, 179],
    ["EPSG:3413", -45, 90, 150, 170],
    // Further away, points are more than 10 meters off.
    ["+proj=utm +zone=33 +datum=WGS84", 15, 30, 77, 78.5],
    ["+proj=utm +zone=33 +south +datum=WGS84", 15, -30, 77, 78.5],
    [
      "+proj=col_urban +lat_0=4.680486111111 +lon_0=-74.146591666667 +x_0=92334.879 +y_0=109320.965 +h_0=2550 +ellps=GRS80",
      -74.146591666667,
      4.680486111111,
      60,
      66,
    ],
    // The map is folded where the axis of its cone is, 10.26 degrees away.
    [
      "+proj=krovak +lat_0=49.5 +lon_0=24.83333333333333 +alpha=30.28813972222222 +k=0.9999 +ellps=bessel",
      24.83333333333333,
      49.5,
      10,
      10.26,
    ],
    // From the north pole on, 43.05 degrees away, places have a wrong point.
    [DEFINITIONS["Swiss oblique Mercator"], 7.4396, 46.9524, 42.5, 43.05],
    ["EPSG:3031", 0, -90, 150, 170],
    ["+proj=aeqd +lat_0=45 +lon_0=-75 +datum=WGS84", -75, 45, 165, 179],
  ])("of %s is a circle around its middle", (definition, lng, lat, least, most) => {
    const { center, radius } = circleOf(definition);
    expect(center.lng).toBeCloseTo(lng, 9);
    expect(center.lat).toBeCloseTo(lat, 9);
    expect(radius).toBeGreaterThan(least);
    expect(radius).toBeLessThanOrEqual(most);
  });

  it("is read from WKT too", () => {
    const wkt =
      'PROJCS["Texas",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Lambert_Conformal_Conic"],PARAMETER["False_Easting",1968500.0],PARAMETER["False_Northing",6561666.666666666],PARAMETER["Central_Meridian",-99.0],PARAMETER["Standard_Parallel_1",28.38333333333333],PARAMETER["Standard_Parallel_2",30.28333333333333],PARAMETER["Latitude_Of_Origin",27.83333333333333],UNIT["Foot_US",0.3048006096012192]]';
    expect(edgeOf(wkt)).toEqual({ type: "meridian", longitude: expect.closeTo(81, 9) });
  });

  // The areas that these systems are for, as EPSG has them: west, south, east and north.
  it.each([
    ["UTM 33N", "+proj=utm +zone=33 +datum=WGS84", [12, 0, 18, 84]],
    ["UTM 33S", "+proj=utm +zone=33 +south +datum=WGS84", [12, -80, 18, 0]],
    [
      "Great Britain",
      "+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy",
      [-9.01, 49.75, 2.01, 61.01],
    ],
    [
      "Germany",
      "+proj=tmerc +lat_0=0 +lon_0=9 +k=1 +x_0=3500000 +y_0=0 +ellps=bessel",
      [7.5, 47.27, 10.51, 55.09],
    ],
    [
      "South Africa",
      "+proj=tmerc +lat_0=0 +lon_0=19 +k=1 +x_0=0 +y_0=0 +axis=wsu +ellps=WGS84",
      [17.99, -34.88, 20, -28.03],
    ],
    [
      "Argentina",
      "+proj=tmerc +lat_0=-90 +lon_0=-72 +k=1 +x_0=1500000 +y_0=0 +ellps=WGS84",
      [-73.59, -52, -70.5, -36.16],
    ],
    [
      "Switzerland",
      "+proj=somerc +lat_0=46.95240555555556 +lon_0=7.439583333333333 +k_0=1 +x_0=2600000 +y_0=1200000 +ellps=bessel",
      [5.96, 45.82, 10.49, 47.81],
    ],
    [
      "Czechia",
      "+proj=krovak +lat_0=49.5 +lon_0=24.83333333333333 +alpha=30.28813972222222 +k=0.9999 +ellps=bessel",
      [12.09, 47.73, 22.56, 51.06],
    ],
    [
      "New Zealand",
      "+proj=nzmg +lat_0=-41 +lon_0=173 +x_0=2510000 +y_0=6023150 +ellps=intl",
      [166.37, -47.33, 178.63, -34.1],
    ],
    [
      "Alaska",
      "+proj=omerc +lat_0=57 +lonc=-133.6666666666667 +alpha=323.1301023611111 +k=0.9999 +x_0=5000000 +y_0=-5000000 +no_uoff +gamma=323.1301023611111 +datum=NAD83",
      [-141, 54.61, -129.99, 60.35],
    ],
    [
      "Malaysia",
      "+proj=omerc +lat_0=4 +lonc=102.25 +alpha=323.0257964666666 +k=0.99984 +x_0=804671 +y_0=0 +no_uoff +gamma=323.1301023611111 +ellps=GRS80",
      [98.02, 1.13, 105.82, 7.81],
    ],
    [
      "the Netherlands",
      "+proj=sterea +lat_0=52.15616055555555 +lon_0=5.38763888888889 +k=0.9999079 +x_0=155000 +y_0=463000 +ellps=bessel",
      [3.2, 50.75, 7.22, 53.7],
    ],
    [
      "Brazil",
      "+proj=poly +lat_0=0 +lon_0=-54 +x_0=5000000 +y_0=10000000 +ellps=GRS80",
      [-74.01, -35.71, -25.28, 7.04],
    ],
    [
      "Palestine",
      "+proj=cass +lat_0=31.73409694444445 +lon_0=35.21208055555556 +x_0=170251.555 +y_0=126867.909 +a=6378300.789 +b=6356566.435",
      [34.17, 29.18, 39.31, 33.38],
    ],
  ] as const)("is far away from what a system is for: %s", (_, definition, area) => {
    const { center, radius } = circleOf(definition);
    const [west, south, east, north] = area;
    for (const lng of [west, (west + east) / 2, east]) {
      for (const lat of [south, (south + north) / 2, north]) {
        expect(distance([center.lng, center.lat], [lng, lat])).toBeLessThan(radius - 1);
      }
    }
  });

  it("is not known for what is no map, or only works in a narrow strip", () => {
    expect(edgeOf("+proj=geocent +datum=WGS84")).toBeUndefined();
    expect(
      edgeOf("+proj=tmerc +approx +lat_0=0 +lon_0=9 +k=1 +x_0=3500000 +ellps=bessel"),
    ).toBeUndefined();
  });

  it("stays the same", () => {
    const projection = new Proj4Projection("EPSG:3035");
    expect(projection.edge).toBe(projection.edge);
  });
});

describe("a map up to its edge", () => {
  it.each(ALL)("has a point for each place, and is not torn: %s", (name, definition) => {
    // These calculate through a sphere, which leaves a small tear on the other side of the earth.
    const mostOff = name.startsWith("oblique") ? 1.3 : 0.01;
    const projection = new Proj4Projection(definition);
    const { edge, metersPerUnit } = projection;
    const next = random(4711);
    let [count, lost, furthestOff, mostStretched] = [0, 0, 0, 0];
    for (let i = 0; i < 3000; i += 1) {
      const lat = Math.asin(2 * next() - 1) / RADIANS;
      const lng = 360 * next() - 180;
      const angle = 2 * Math.PI * next();
      const nearLat = lat + 0.01 * Math.sin(angle);
      const near: Position = [lng + (0.01 * Math.cos(angle)) / Math.cos(lat * RADIANS), nearLat];
      const isIn =
        edge?.type === "circle"
          ? Math.max(
              distance([edge.center.lng, edge.center.lat], [lng, lat]),
              distance([edge.center.lng, edge.center.lat], near),
            ) < edge.radius
          : edge !== undefined &&
            Math.abs(((lng - edge.longitude + 540) % 360) - 180) > 0.1 &&
            Math.abs(lat) < 60;
      if (!isIn) {
        continue;
      }
      count += 1;
      const point = projection.project({ lat, lng });
      const place = projection.unproject(point);
      if (place) {
        furthestOff = Math.max(furthestOff, distance([place.lng, place.lat], [lng, lat]));
      } else {
        lost += 1;
      }
      const other = projection.project({ lat: near[1], lng: near[0] });
      const apart = Math.hypot(other.x - point.x, other.y - point.y) * metersPerUnit;
      mostStretched = Math.max(mostStretched, apart / (0.01 * DEGREE));
    }
    expect(count).toBeGreaterThan(300);
    expect(furthestOff).toBeLessThan(mostOff);
    expect(mostStretched).toBeLessThan(60);
    // For a few of them, proj4 gives up in Cassini.
    expect(lost / count).toBeLessThan(0.01);
  });

  it.each(ALL)("shows areas that are cut there, in one piece each: %s", (_, definition) => {
    const projection = new Proj4Projection(definition);
    const areas = [
      box(20, 41, 190, 78), // Such as Russia
      box(-170, -56, -30, 72),
      box(-60, -20, 60, 20),
      box(100, -50, 260, 10),
      parallel(-60),
      parallel(-10),
      parallel(65),
    ];
    let [count, steps, longest] = [0, 0, 0];
    for (const ring of areas.flatMap((area) => cutFor(projection, area)).flat()) {
      count += 1;
      const shape = projection.projectShape(ring.flat());
      expect(shape).toBeDefined();
      for (const [i, [lng, lat]] of ring.entries()) {
        const [toLng, toLat] = ring[i + 1] ?? [lng, lat];
        // The way along a pole can be wide, and poles can be far away.
        if (shape && Math.max(Math.abs(lat), Math.abs(toLat)) < 65.5) {
          const { points } = shape;
          const step = Math.hypot(
            (points[2 * i + 2] ?? points[2 * i] ?? 0) - (points[2 * i] ?? 0),
            (points[2 * i + 3] ?? points[2 * i + 1] ?? 0) - (points[2 * i + 1] ?? 0),
          );
          const degrees = Math.hypot(toLng - lng, toLat - lat);
          steps += 1;
          longest = Math.max(
            longest,
            (step * projection.metersPerUnit) / (60 * DEGREE * degrees + 1000),
          );
        }
      }
    }
    expect(count).toBeGreaterThan(2);
    expect(steps).toBeGreaterThan(100);
    expect(longest).toBeLessThan(1);
  });

  it("leaves nothing of the area around the south pole on a map around the north pole", () => {
    const projection = new Proj4Projection("+proj=ortho +lat_0=90 +lon_0=0 +R=6371000");
    expect(cutFor(projection, parallel(-60))).toEqual([]);
    expect(cutFor(projection, parallel(60))).toHaveLength(1);
  });
});

describe("projectShape at the edge of the map", () => {
  it.each([
    ["+proj=merc +lon_0=0 +ellps=intl +towgs84=-87,-98,-121", 0],
    ["+proj=merc +lon_0=0 +ellps=intl +towgs84=-87,98,-121", 0],
    ["+proj=moll +lon_0=10 +ellps=intl +towgs84=-87,-98,-121", 10],
    [DEFINITIONS["conformal conic of another datum"], 13.33333333333333],
    [
      "+proj=lcc +lat_1=51.16666723333333 +lat_2=49.8333339 +lat_0=90 +lon_0=4.367486666666666 +ellps=intl +towgs84=-106.8686,52.2978,-103.7239,0.3366,-0.457,1.8422,-1.2747",
      4.367486666666666,
    ],
  ])(
    "keeps a shape in one piece where the datum moves it over the edge: %s",
    (definition, middle) => {
      const projection = new Proj4Projection(definition);
      for (const [from, to] of [
        [170, 180],
        [-180, -170],
        [170, 179.9999],
      ] as const) {
        const ring = box(middle + from, 0, middle + to, 10);
        const [shape, beside] = [
          projection.projectShape(ring.flat()),
          projection.projectShape(ring.flatMap(([lng, lat]) => [lng - Math.sign(from), lat])),
        ];
        const widthOf = ({ bounds: [minX, , maxX] }: NonNullable<typeof shape>): number =>
          maxX - minX;
        expect(shape && beside && widthOf(shape) / widthOf(beside)).toBeCloseTo(1, 0);
      }
    },
  );

  it("goes nearly up to a pole that is infinitely far away on a conic map", () => {
    const projection = new Proj4Projection(DEFINITIONS["conformal conic"]);
    const parts = cutFor(projection, parallel(-60));
    expect(parts).toHaveLength(1);
    const shape = projection.projectShape(parts.flat(2).flat());
    const [minX = 0, minY = 0, maxX = 0, maxY = 0] = shape?.bounds ?? [];
    expect(Math.max(-minX, -minY, maxX, maxY)).toBeLessThan(1e9);
    // All of the earth to the north of it is inside, with the middle of the map.
    expect(minX < -2e7 && maxX > 2e7 && minY < -2e7 && maxY > 2e7).toBe(true);
  });

  it("does not show the other side of the earth because of that", () => {
    const gnomonic = new Proj4Projection(DEFINITIONS.gnomonic);
    expect(gnomonic.projectShape(box(60, -80, 100, -60).flat())).toBeUndefined();
  });
});
