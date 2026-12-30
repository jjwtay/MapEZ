import proj4 from "proj4";
import { describe, expect, expectTypeOf, it } from "vitest";
import { Proj4Projection } from "../src/index.js";

/** One of each kind that proj4 knows, and with all that it looks at beside the formula. */
const DEFINITIONS = [
  "EPSG:4326",
  "EPSG:4269",
  "EPSG:3857",
  "EPSG:32633",
  "EPSG:5041",
  "+proj=longlat +datum=WGS84 +pm=ferro",
  "+proj=longlat +datum=WGS84 +lon_wrap=180",
  "+proj=longlat +ellps=bessel",
  "+proj=longlat +ellps=bessel +towgs84=577.326,90.129,463.919,5.137,1.474,5.297,2.4232",
  "+proj=geocent +datum=WGS84",
  "+proj=merc +lon_0=150 +datum=WGS84",
  "+proj=merc +ellps=intl +towgs84=-87,-98,-121",
  "+proj=merc +a=6378137 +b=6378137 +nadgrids=@null",
  "+proj=merc +ellps=WGS84 +towgs84=0,0,0",
  "+proj=merc +ellps=intl +towgs84=0,0,0",
  "+proj=eqc +lat_ts=30 +datum=WGS84",
  "+proj=cea +lat_ts=30 +datum=WGS84",
  "+proj=mill +datum=WGS84",
  "+proj=moll +lon_0=20 +pm=ferro +datum=WGS84",
  "+proj=robin +datum=WGS84",
  "+proj=sinu +datum=WGS84",
  "+proj=eqearth +datum=WGS84",
  "+proj=eck6 +datum=WGS84",
  "+proj=vandg +lon_0=10 +R=6371000",
  "+proj=bonne +lat_1=45 +lon_0=2 +R=6371000",
  "+proj=lcc +lat_1=33 +lat_2=45 +lat_0=39 +lon_0=-96 +x_0=600000 +datum=NAD83 +units=us-ft",
  "+proj=lcc +lat_1=49 +lat_2=46 +lat_0=47.5 +lon_0=13.33333333333333 +x_0=400000 +y_0=400000 +ellps=bessel +towgs84=577.326,90.129,463.919,5.137,1.474,5.297,2.4232",
  "+proj=lcc +lat_1=46.8 +lat_0=46.8 +lon_0=0 +k_0=0.99987742 +x_0=600000 +y_0=2200000 +a=6378249.2 +b=6356515 +towgs84=-168,-60,320,0,0,0,0 +pm=paris",
  "+proj=aea +lat_1=29.5 +lat_2=45.5 +lat_0=23 +lon_0=-96 +datum=NAD83",
  "+proj=eqdc +lat_1=20 +lat_2=60 +lat_0=40 +lon_0=-96 +datum=NAD83",
  "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84",
  "+proj=sterea +lat_0=52.156 +lon_0=5.3876 +k=0.9999079 +x_0=155000 +y_0=463000 +ellps=bessel +towgs84=565.4171,50.3319,465.5524,-0.398957,0.343988,-1.87740,4.0725",
  "+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80",
  "+proj=aeqd +lat_0=45 +lon_0=-75 +datum=WGS84",
  "+proj=ortho +lat_0=40 +lon_0=-100 +R=6371000",
  "+proj=geos +h=35785831 +lon_0=140.7 +sweep=y +datum=WGS84",
  "+proj=utm +zone=33 +datum=WGS84",
  "+proj=utm +zone=56 +south +datum=WGS84 +units=km",
  "+proj=tmerc +lat_0=0 +lon_0=19 +k=1 +axis=wsu +ellps=WGS84",
  "+proj=tmerc +approx +lat_0=0 +lon_0=9 +ellps=bessel",
  "+proj=cass +lat_0=31.734 +lon_0=35.212 +a=6378300.789 +b=6356566.435",
  "+proj=poly +lat_0=0 +lon_0=-54 +x_0=5000000 +y_0=10000000 +ellps=GRS80",
  "+proj=somerc +lat_0=46.9524 +lon_0=7.4396 +x_0=2600000 +y_0=1200000 +ellps=bessel +towgs84=674.374,15.056,405.346",
  "+proj=krovak +lat_0=49.5 +lon_0=24.83333333333333 +alpha=30.28813972222222 +k=0.9999 +ellps=bessel",
  "+proj=nzmg +lat_0=-41 +lon_0=173 +x_0=2510000 +y_0=6023150 +ellps=intl",
  "+proj=labrd +lat_0=-18.9 +lon_0=46.43722916666667 +azi=18.9 +k_0=0.9995 +x_0=400000 +y_0=800000 +ellps=intl",
  "+proj=col_urban +lat_0=4.6804 +lon_0=-74.1465 +x_0=92334.879 +y_0=109320.965 +h_0=2550 +ellps=GRS80",
  "+proj=qsc +lat_0=0 +lon_0=0 +ellps=WGS84",
  "+proj=ob_tran +o_proj=longlat +o_lat_p=39.25 +o_lon_p=0 +lon_0=18 +R=6371000",
  "+proj=ob_tran +o_proj=moll +o_lat_p=45 +o_lon_p=-90 +lon_0=60 +R=6371000",
  'PROJCS["Texas",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Lambert_Conformal_Conic"],PARAMETER["False_Easting",1968500.0],PARAMETER["False_Northing",6561666.666666666],PARAMETER["Central_Meridian",-99.0],PARAMETER["Standard_Parallel_1",28.38333333333333],PARAMETER["Standard_Parallel_2",30.28333333333333],PARAMETER["Latitude_Of_Origin",27.83333333333333],UNIT["Foot_US",0.3048006096012192]]',
];

const OBLIQUE_MERCATOR =
  "+proj=omerc +lat_0=4 +lonc=102.25 +alpha=323.0257964666666 +k=0.99984 +no_uoff +gamma=323.1301023611111 +ellps=GRS80";
/** Where that map is stretched without end, and proj4 throws. */
const WITHOUT_POINT = { lng: 15.535418208095855, lat: -36.949800783509936 };

/** Positions all over the earth, with the poles, both sides of the 180° line, and some past it. */
const POSITIONS: readonly number[] = Array.from({ length: 37 }, (_, row) =>
  Array.from({ length: 51 }, (__, column) => [-200 + 8 * column, -90 + 5 * row]),
).flat(2);

/** What proj4 itself gives, for each pair of numbers. */
function withProj4(
  convert: (pair: [number, number]) => readonly number[],
  numbers: ArrayLike<number>,
): readonly number[] {
  const all: number[] = [];
  for (let i = 0; i < numbers.length; i += 2) {
    const [a = Number.NaN, b = Number.NaN] = convert([
      numbers[i] ?? Number.NaN,
      numbers[i + 1] ?? Number.NaN,
    ]);
    all.push(a, b);
  }
  return all;
}

/** How many numbers are not the same to the last digit. */
const differences = (a: ArrayLike<number>, b: ArrayLike<number>): number =>
  Array.from(a).filter((value, i) => value !== b[i] && !(Number.isNaN(value) && Number.isNaN(b[i])))
    .length + Math.abs(a.length - b.length);

describe("Proj4Projection.projectPositions", () => {
  it("takes positions and an array for the points", () => {
    const { projectPositions } = Proj4Projection.prototype;
    expectTypeOf(projectPositions).parameters.toEqualTypeOf<
      [ArrayLike<number>, (Float64Array | undefined)?]
    >();
    expectTypeOf(projectPositions).returns.toEqualTypeOf<Float64Array>();
  });

  it.each([...DEFINITIONS, OBLIQUE_MERCATOR])("gives the points of project: %s", (definition) => {
    const projection = new Proj4Projection(definition);
    const points = projection.projectPositions(POSITIONS);
    const single = POSITIONS.flatMap((lng, i) => {
      const { x, y } =
        i % 2 === 0 ? projection.project({ lng, lat: POSITIONS[i + 1] ?? 0 }) : { x: 0, y: 0 };
      return i % 2 === 0 ? [x, y] : [];
    });
    expect(points).toHaveLength(POSITIONS.length);
    expect(differences(points, single)).toBe(0);
  });

  it("writes into an array that is given, which can be that of the positions", () => {
    const projection = new Proj4Projection("EPSG:3857");
    const expected = projection.projectPositions([10, 50, -170, -20]);
    const out = new Float64Array(6).fill(7);
    expect(projection.projectPositions([10, 50, -170, -20], out)).toBe(out);
    expect(Array.from(out)).toEqual([...expected, 7, 7]);
    const both = Float64Array.of(10, 50, -170, -20);
    expect(projection.projectPositions(both, both)).toBe(both);
    expect(both).toEqual(expected);
  });

  it("gives NaN for what is no position or has no point, and goes on", () => {
    const gnomonic = new Proj4Projection("+proj=gnom +lat_0=90 +lon_0=0 +R=6371000");
    const positions = [
      [0, 90],
      [0, -80],
      [Number.NaN, 80],
      [10, Infinity],
      [0, 80],
    ];
    const points = gnomonic.projectPositions(positions.flat());
    const { x, y } = gnomonic.project({ lng: 0, lat: 80 });
    expect(Array.from(points.subarray(2, 8))).toEqual(Array(6).fill(Number.NaN));
    expect(Array.from(points.subarray(8))).toEqual([x, y]);
    expect(Math.hypot(points[0] ?? 1, points[1] ?? 1)).toBeLessThan(1e-3);
  });

  it.each(["EPSG:3857", "EPSG:4326", "+proj=merc +ellps=intl +towgs84=-87,-98,-121"])(
    "does not throw for these with %s, as project does",
    (definition) => {
      const projection = new Proj4Projection(definition);
      const points = projection.projectPositions([Number.NaN, 0, 0, -Infinity, 10, 50]);
      const { x, y } = projection.project({ lng: 10, lat: 50 });
      expect(Array.from(points)).toEqual([...Array(4).fill(Number.NaN), x, y]);
    },
  );
});

describe("the numbers of proj4", () => {
  it.each(DEFINITIONS)("are the same for %s", (definition) => {
    const projection = new Proj4Projection(definition);
    const converter = proj4("EPSG:4326", definition);
    const points = withProj4((position) => converter.forward(position), POSITIONS);
    expect(differences(projection.projectPositions(POSITIONS), points)).toBe(0);

    // Only points in the first world, and where the way back needs no correction.
    const { worldWidth = Infinity } = projection;
    const { x: middle } = projection.project({ lng: 0, lat: 0 });
    const near = points.filter((_, i) => {
      const [x = Number.NaN, y = Number.NaN] = points.slice(i - (i % 2), i - (i % 2) + 2);
      return (
        Number.isFinite(y) && Math.abs(x - (worldWidth < Infinity ? middle : x)) < worldWidth / 3
      );
    });
    const places = withProj4((point) => converter.inverse(point), near);
    const isPlain = (i: number): boolean =>
      Math.abs(places[i - (i % 2)] ?? Number.NaN) <= 180 &&
      Math.abs(places[i - (i % 2) + 1] ?? Number.NaN) <= 90;
    const found = projection.unprojectPositions(near, undefined, { check: false });
    const [plain, own] = [places, Array.from(found)].map((all) => all.filter((_, i) => isPlain(i)));
    expect(differences(own ?? [], plain ?? [])).toBe(0);
    expect(own?.length).toBeGreaterThan(100);
  });
});

describe("Proj4Projection.project, for a position that is not finite", () => {
  it.each([
    "EPSG:3857",
    "EPSG:4326",
    "EPSG:3413",
    "+proj=merc +ellps=intl +towgs84=-87,-98,-121",
    "+proj=vandg +R=6371000",
  ])("throws the TypeError of proj4 with %s", (definition) => {
    const projection = new Proj4Projection(definition);
    for (const position of [
      { lat: Number.NaN, lng: 0 },
      { lat: 0, lng: Infinity },
    ]) {
      expect(() => projection.project(position)).toThrow(TypeError);
    }
  });
});

describe("Bonne, beside the map", () => {
  it("has no place, and proj4 throws for some of these points", () => {
    const projection = new Proj4Projection("+proj=bonne +lat_1=45 +lon_0=2 +R=6371000");
    const beside = [3e7, 3e7, -4e7, 1e7, 2e7, -4e7];
    expect(() => proj4("EPSG:4326", projection.definition).inverse([3e7, 3e7])).toThrow(Error);
    expect(projection.unproject({ x: 3e7, y: 3e7 })).toBeUndefined();
    expect(Array.from(projection.unprojectPositions(beside))).toEqual(Array(6).fill(Number.NaN));
  });
});

describe("oblique Mercator, where the map is stretched without end", () => {
  const projection = new Proj4Projection(OBLIQUE_MERCATOR);

  it("has no point for a place there", () => {
    const { x, y } = projection.project({ lat: WITHOUT_POINT.lat, lng: WITHOUT_POINT.lng });
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(false);
    const { lng, lat } = WITHOUT_POINT;
    expect(projection.projectShape([lng, lat, lng + 5, lat, lng, lat + 5])).toBeUndefined();
  });

  it("has no place for a point that far away", () => {
    expect(projection.unproject({ x: 1e9, y: 1e9 })).toBeUndefined();
    expect(Array.from(projection.unprojectPositions([1e9, 1e9]))).toEqual([Number.NaN, Number.NaN]);
  });
});
