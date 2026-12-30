import proj4 from "proj4";
import { describe, expect, expectTypeOf, it, onTestFinished } from "vitest";
import { Proj4Mapi, Proj4Projection } from "../src/index.js";

const MERCATOR_WORLD = 2 * Math.PI * 6_378_137;

/** A place in each system and its point, as PROJ 9.8.1 gives it with the database of EPSG. */
const SYSTEMS = [
  { code: "EPSG:3395", lng: 10, lat: 50, x: 1_113_194.9079, y: 6_413_524.5942 },
  { code: "EPSG:3832", lng: -170, lat: -20, x: 4_452_779.6317, y: -2_258_423.6491 },
  { code: "EPSG:32661", lng: 30, lat: 75, x: 2_837_275.0969, y: 549_796.9923 },
  { code: "EPSG:32761", lng: 30, lat: -75, x: 2_837_275.0969, y: 3_450_203.0077 },
  { code: "EPSG:3413", lng: 30, lat: 75, x: 1_578_206.4037, y: -422_879.1313 },
  { code: "EPSG:3031", lng: 30, lat: -75, x: 819_391.6192, y: 1_419_227.9158 },
  { code: "EPSG:3995", lng: 30, lat: 75, x: 819_391.6192, y: -1_419_227.9158 },
  { code: "EPSG:5070", lng: -100, lat: 40, x: -338_390.5876, y: 1_894_100.14 },
  { code: "EPSG:3978", lng: -100, lat: 60, x: -270_911.9365, y: 1_214_944.4129 },
  { code: "EPSG:3035", lng: 5, lat: 50, x: 3_962_799.451, y: 2_999_718.8532 },
] as const;

/** Other names of systems that proj4 knows. */
const OTHER_NAMES = [
  { code: "CRS:84", same: "EPSG:4326" },
  { code: "EPSG:102100", same: "EPSG:3857" },
] as const;

const CODES = [...SYSTEMS, ...OTHER_NAMES].map(({ code }) => code);

/** WKT of a system in degrees, or in another unit of angles. */
const geographic = (spheroid: string, unit: string) =>
  `GEOGCS["Of a file",DATUM["Unknown",SPHEROID[${spheroid}]],PRIMEM["Greenwich",0],UNIT[${unit}]]`;

describe("the systems that Proj4Projection knows by their code", () => {
  it.each(SYSTEMS)("projects to $code, and back", ({ code, lng, lat, x, y }) => {
    const projection = new Proj4Projection(code);
    const point = projection.project({ lat, lng });
    expect(point.x).toBeCloseTo(x, 3);
    expect(point.y).toBeCloseTo(y, 3);
    const place = projection.unproject({ x, y });
    expect(place?.lng).toBeCloseTo(lng, 8);
    expect(place?.lat).toBeCloseTo(lat, 8);
  });

  it.each(OTHER_NAMES)("has $code as another name of $same", ({ code, same }) => {
    const [projection, other] = [new Proj4Projection(code), new Proj4Projection(same)];
    const place = { lat: 47.3, lng: 8.5 };
    expect(projection.project(place)).toEqual(other.project(place));
    expect(projection.worldWidth).toBe(other.worldWidth);
  });

  it.each([
    { code: "EPSG:32661", same: "EPSG:5041", lat: 75 },
    { code: "EPSG:32761", same: "EPSG:5042", lat: -75 },
  ])("gives the same numbers for $code as for $same", ({ code, same, lat }) => {
    const place = { lat, lng: 30 };
    expect(new Proj4Projection(code).project(place)).toEqual(
      new Proj4Projection(same).project(place),
    );
  });

  it("repeats the world in the Mercator ones", () => {
    expect(new Proj4Projection("EPSG:3395").worldWidth).toBeCloseTo(MERCATOR_WORLD, 3);
    expect(new Proj4Projection("EPSG:3832").worldWidth).toBeCloseTo(MERCATOR_WORLD, 3);
    expect(new Proj4Projection("EPSG:3413").worldWidth).toBeUndefined();
  });

  it.each(CODES)("keeps %s as the definition", (code) => {
    expect(new Proj4Projection(code).definition).toBe(code);
  });

  it("does not register them with proj4", () => {
    const before = Object.keys(proj4.defs);
    for (const code of CODES) {
      expect(new Proj4Projection(code).definition).toBe(code);
      expect(proj4.defs(code)).toBeUndefined();
    }
    expect(Object.keys(proj4.defs)).toEqual(before);
  });

  it("prefers a definition that the application has registered", () => {
    onTestFinished(() => {
      Reflect.deleteProperty(proj4.defs, "EPSG:3995");
    });
    proj4.defs("EPSG:3995", "+proj=stere +lat_0=90 +lat_ts=71 +x_0=1000 +datum=WGS84 +units=m");
    const { x } = new Proj4Projection("EPSG:3995").project({ lat: 90, lng: 0 });
    expect(x).toBeCloseTo(1000, 6);
  });

  it("knows them for a viewport too", () => {
    const mapi = new Proj4Mapi({
      projection: "EPSG:3413",
      projectedBounds: [-1000, -1000, 1000, 1000],
      width: 200,
      height: 100,
    });
    const pole = mapi.latLngAltToContainerPoint({ lat: 90, lng: 0 });
    expect(pole.x).toBeCloseTo(100, 6);
    expect(pole.y).toBeCloseTo(50, 6);
  });
});

describe("Proj4Projection.metersPerUnit", () => {
  /** A degree at the equator, as OGC defines it. */
  const DEGREE = (6_378_137 * Math.PI) / 180;
  const CALIFORNIA = "+proj=lcc +lat_1=38.4 +lat_2=37 +lat_0=36.5 +lon_0=-120.5 +datum=NAD83";
  const ROTATED = "+proj=ob_tran +o_lon_p=-162 +o_lat_p=39.25 +lon_0=180 +datum=WGS84";
  const CLARKE = '"Clarke 1866",6378206.4,294.9786982';

  it("is a number", () => {
    expectTypeOf<Proj4Projection["metersPerUnit"]>().toEqualTypeOf<number>();
  });

  it.each([
    ["US survey feet", `${CALIFORNIA} +units=us-ft`, 1200 / 3937],
    ["feet", `${CALIFORNIA} +units=ft`, 0.3048],
    ["kilometers", `${CALIFORNIA} +units=km`, 1000],
    ["a unit without a name", `${CALIFORNIA} +to_meter=0.3048`, 0.3048],
    ["meters", `${CALIFORNIA} +units=m`, 1],
    ["no unit", CALIFORNIA, 1],
    ["web mercator", "EPSG:3857", 1],
    ["UTM", "EPSG:32633", 1],
    [
      "feet in WKT",
      `PROJCS["Of a file",${geographic('"GRS 1980",6378137,298.257222101', '"degree",0.0174532925199433')},PROJECTION["Lambert_Conformal_Conic_2SP"],PARAMETER["standard_parallel_1",38.4],PARAMETER["standard_parallel_2",37],PARAMETER["latitude_of_origin",36.5],PARAMETER["central_meridian",-120.5],PARAMETER["false_easting",6561666.667],PARAMETER["false_northing",1640416.667],UNIT["US survey foot",0.304800609601219]]`,
      1200 / 3937,
    ],
    ["a rotated map in meters", `${ROTATED} +o_proj=moll`, 1],
  ])("is the size of the unit for %s", (_, definition, meters) => {
    expect(new Proj4Projection(definition).metersPerUnit).toBeCloseTo(meters, 12);
  });

  it.each([
    ["EPSG:4326", "EPSG:4326"],
    ["CRS:84", "CRS:84"],
    ["another ellipsoid", "+proj=longlat +datum=NAD27"],
    ["another ellipsoid in WKT", geographic(CLARKE, '"Degree",0.0174532925199433')],
    // proj4 gives degrees for these too.
    ["grads in WKT", geographic(CLARKE, '"grad",0.01570796326794897')],
    ["a rotated pole", `${ROTATED} +o_proj=longlat`],
  ])("is that of a degree at the equator for %s", (_, definition) => {
    expect(new Proj4Projection(definition).metersPerUnit).toBeCloseTo(DEGREE, 9);
  });

  it("tells how far apart two points are", () => {
    const places = [
      { lat: 37.5, lng: -120.5 },
      { lat: 37.6, lng: -120.5 },
    ] as const;
    const lengthIn = (units: string) => {
      const projection = new Proj4Projection(`${CALIFORNIA} +units=${units}`);
      const [from, to] = [projection.project(places[0]), projection.project(places[1])];
      return Math.hypot(to.x - from.x, to.y - from.y) * projection.metersPerUnit;
    };
    expect(lengthIn("us-ft")).toBeCloseTo(lengthIn("m"), 6);
  });
});
