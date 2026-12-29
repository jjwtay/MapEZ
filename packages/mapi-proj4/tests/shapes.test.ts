import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type ContainerPlacement,
  Proj4Mapi,
  Proj4Projection,
  type ProjectedBounds,
  type ProjectedShape,
} from "../src/index.js";

const WORLD = 2 * Math.PI * 6378137;
const ARCTIC = "+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m +no_defs";
const mercator = new Proj4Projection("EPSG:3857");
const arctic = new Proj4Projection(ARCTIC);

/** A tile of `degrees` at the equator, in web mercator. */
function tile(west: number, degrees: number): Proj4Mapi {
  const [left, right] = [west, west + degrees].map((lng) => (lng / 360) * WORLD);
  const half = (degrees / 720) * WORLD;
  return new Proj4Mapi({
    projectedBounds: [left ?? 0, -half, right ?? 0, half],
    width: 256,
    height: 256,
    projection: mercator,
  });
}

function placed(shape: ProjectedShape, { scaleX, offsetX, scaleY, offsetY }: ContainerPlacement) {
  const points: (readonly [number, number])[] = [];
  for (let i = 0; i < shape.points.length; i += 2) {
    points.push([
      (shape.points[i] ?? 0) * scaleX + offsetX,
      (shape.points[i + 1] ?? 0) * scaleY + offsetY,
    ]);
  }
  return points;
}

function shapeOf(projection: Proj4Projection, lngLats: readonly number[], ends?: number[]) {
  const shape = projection.projectShape(lngLats, ends);
  if (!shape) {
    throw new Error("no shape");
  }
  return shape;
}

const widthOf = ({ bounds: [minX, , maxX] }: ProjectedShape): number => maxX - minX;

describe("Proj4Viewport", () => {
  it("takes the box of a WMS request instead of bounds in degrees", () => {
    expectTypeOf<ProjectedBounds>().toEqualTypeOf<
      readonly [minX: number, minY: number, maxX: number, maxY: number]
    >();
    const inDegrees = new Proj4Mapi({
      bounds: { north: 60, south: 40, east: 20, west: 0 },
      width: 200,
      height: 300,
    });
    const [sw, ne] = [
      mercator.project({ lat: 40, lng: 0 }),
      mercator.project({ lat: 60, lng: 20 }),
    ];
    const inMeters = new Proj4Mapi({
      projectedBounds: [sw.x, sw.y, ne.x, ne.y],
      width: 200,
      height: 300,
      projection: "EPSG:3857",
    });
    const place = { lat: 51.5, lng: 11 };
    const expected = inDegrees.latLngAltToContainerPoint(place);
    const actual = inMeters.latLngAltToContainerPoint(place);
    expect(actual.x).toBeCloseTo(expected.x, 6);
    expect(actual.y).toBeCloseTo(expected.y, 6);
  });

  it("works for a box around a pole, which has no bounds in degrees", () => {
    const mapi = new Proj4Mapi({
      projectedBounds: [-1e6, -1e6, 1e6, 1e6],
      width: 100,
      height: 100,
      projection: arctic,
    });
    const { x, y } = mapi.latLngAltToContainerPoint({ lat: 90, lng: 0 });
    expect(x).toBeCloseTo(50);
    expect(y).toBeCloseTo(50);
  });

  it.each([[[0, 0, 0, 1]], [[0, 1, 1, 0]], [[0, 0, Number.NaN, 1]]] as const)(
    "does not take the box %j",
    (projectedBounds) => {
      expect(() => new Proj4Mapi({ projectedBounds, width: 1, height: 1 })).toThrow(RangeError);
    },
  );
});

describe("Proj4Projection", () => {
  it("projects a position", () => {
    const { x, y } = mercator.project({ lat: 45, lng: 90 });
    expect(x).toBeCloseTo(WORLD / 4, 3);
    expect(y).toBeCloseTo(5621521.486, 2);
  });

  it("knows how wide the world is, if it repeats", () => {
    expect(mercator.worldWidth).toBeCloseTo(WORLD, 3);
    expect(arctic.worldWidth).toBeUndefined();
  });

  it.each([
    "+proj=longlat",
    "+proj=eqc +lat_ts=30",
    "+proj=cea +lat_ts=30",
    "+proj=mill",
    "+proj=merc +lon_0=150",
    "+proj=moll",
    "+proj=robin",
    "+proj=sinu",
    "+proj=eqearth",
    "+proj=eck6",
  ])("gives %s a width, since it repeats the world", (definition) => {
    const projection = new Proj4Projection(`${definition} +datum=WGS84`);
    const [middle, east] = [0, 90].map((lng) => projection.project({ lat: 0, lng: lng + 20 }).x);
    const quarter = (east ?? 0) - (middle ?? 0);
    expect(projection.worldWidth).toBeGreaterThan(0);
    expect(Math.abs(quarter * 4 - (projection.worldWidth ?? 0))).toBeLessThan(1e-3);
  });

  it.each([
    "+proj=ortho +lat_0=0",
    "+proj=stere +lat_0=0",
    "+proj=laea +lat_0=0",
    "+proj=aeqd +lat_0=0",
    "+proj=gnom +lat_0=0",
    "+proj=gnom +lat_0=45",
    "+proj=gnom +lat_0=90",
    "+proj=geos +h=35785831",
    "+proj=vandg",
    "+proj=cass",
    "+proj=poly",
    "+proj=tmerc",
    "+proj=eqdc +lat_1=20 +lat_2=60",
  ])("gives %s no width, although its equator can be a straight line", (definition) => {
    const projection = new Proj4Projection(`${definition} +lon_0=0 +datum=WGS84 +units=m`);
    expect(projection.worldWidth).toBeUndefined();
  });

  it("does not move a point by the width of a world that does not repeat", () => {
    const projection = new Proj4Projection("+proj=stere +lat_0=0 +lon_0=0 +datum=WGS84 +units=m");
    const mapi = new Proj4Mapi({
      projectedBounds: [-1e7, -1e7, 1e7, 1e7],
      width: 256,
      height: 256,
      projection,
    });
    expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 150 }).x).toBeCloseTo(737.4, 0);
  });

  it("throws an Error for a projection that proj4 does not know", () => {
    expect(() => new Proj4Projection("EPSG:99999")).toThrow(/Unknown projection "EPSG:99999"/);
  });
});

describe("a projected shape", () => {
  it("lands where its positions do", () => {
    const lngLats = [8, 47, 9, 47.5, 10, 46, 8, 47];
    const shape = shapeOf(mercator, lngLats);
    const mapi = new Proj4Mapi({
      bounds: { north: 48, south: 45, east: 11, west: 7 },
      width: 256,
      height: 256,
      projection: mercator,
    });
    const placements = mapi.placementsOf(shape.bounds);
    expect(placements).toHaveLength(1);
    const points = placements.flatMap((placement) => placed(shape, placement));
    points.forEach(([x, y], i) => {
      const lng = lngLats[2 * i] ?? 0;
      const lat = lngLats[2 * i + 1] ?? 0;
      const expected = mapi.latLngAltToContainerPoint({ lat, lng });
      expect(x).toBeCloseTo(expected.x, 2);
      expect(y).toBeCloseTo(expected.y, 2);
    });
  });

  it("can be written into an array of yours", () => {
    const out = new Float32Array(4);
    expect(shapeOf(mercator, [0, 0, 1, 1]).points).toHaveLength(4);
    expect(mercator.projectShape([0, 0, 1, 1], undefined, out)?.points).toBe(out);
    expect(out[2]).toBeGreaterThan(0);
  });

  it("does not have to be drawn on a viewport that it is not in", () => {
    const { bounds } = shapeOf(mercator, [8, 1, 9, 1, 9, 2]);
    expect(tile(0, 22.5).placementsOf(bounds)).toHaveLength(1);
    expect(tile(22.5, 22.5).placementsOf(bounds)).toHaveLength(0);
    // 13.5° are 153.6 pixels.
    expect(tile(22.5, 22.5).placementsOf(bounds, 153)).toHaveLength(0);
    expect(tile(22.5, 22.5).placementsOf(bounds, 154)).toHaveLength(1);
  });
});

describe("a shape across the 180° line", () => {
  const across = {
    "from 170 to -170": [170, 0, -170, 0, -170, 5, 170, 5, 170, 0],
    "from 170 to 190": [170, 0, 190, 0, 190, 5, 170, 5, 170, 0],
    "from -190 to -170": [-190, 0, -170, 0, -170, 5, -190, 5, -190, 0],
    "with points on the line": [170, 0, 180, 0, -180, 0, -170, 0, -170, 5, 180, 5, 170, 5, 170, 0],
  };

  describe.each(Object.entries(across))("%s", (_, lngLats) => {
    const shape = shapeOf(mercator, lngLats);

    it("is one piece", () => {
      expect(widthOf(shape)).toBeCloseTo((20 / 360) * WORLD, 0);
    });

    it.each([
      ["across it", 170, 113.8, 0],
      ["west of it", 157.5, 142.2, 1],
      ["east of it", -180, -113.8, 1],
      ["in the next world", 180, -113.8, 1],
    ])("is at the right place on a tile %s", (name, west, left) => {
      const mapi = name === "across it" ? tile(160, 22.5) : tile(west, 22.5);
      const placements = mapi.placementsOf(shape.bounds);
      expect(placements).toHaveLength(1);
      const xs = placements.flatMap((placement) => placed(shape, placement)).map(([x]) => x);
      expect(Math.min(...xs)).toBeCloseTo(left, 0);
      expect(Math.max(...xs)).toBeCloseTo(left + (20 / 22.5) * 256, 0);
    });

    it("is not on a tile far away, where single points are on both sides", () => {
      expect(tile(0, 22.5).placementsOf(shape.bounds)).toHaveLength(0);
    });

    it("is on both ends of a viewport of the whole world", () => {
      const mapi = tile(-180, 360);
      const starts = mapi
        .placementsOf(shape.bounds)
        .map((placement) => Math.min(...placed(shape, placement).map(([x]) => x)));
      expect(starts).toHaveLength(2);
      expect(Math.min(...starts)).toBeCloseTo((-10 / 360) * 256, 1);
      expect(Math.max(...starts)).toBeCloseTo((350 / 360) * 256, 1);
    });
  });

  it("can be wider than half of the world", () => {
    const lngLats = [100, 0, 160, 0, -140, 0, -60, 0, -60, 5, -140, 5, 160, 5, 100, 5, 100, 0];
    expect(widthOf(shapeOf(mercator, lngLats))).toBeCloseTo((200 / 360) * WORLD, 0);
  });

  it("keeps a hole in the same world as the outline", () => {
    const outline = [170, 0, -170, 0, -170, 5, 170, 5, 170, 0];
    const hole = [-178, 1, -174, 1, -174, 2, -178, 1];
    const shape = shapeOf(mercator, [...outline, ...hole], [5, 9]);
    expect(widthOf(shape)).toBeCloseTo((20 / 360) * WORLD, 0);
  });

  it("is one piece on a polar map too, which has no edge there", () => {
    const shape = shapeOf(arctic, [170, 70, -170, 70, -170, 75, 170, 75, 170, 70]);
    expect(widthOf(shape)).toBeLessThan(1.2e6);
  });
});

describe("a shape with a pole in it", () => {
  /** As data often has it: along the coast, and then along the edge of the map over the pole. */
  const antarctica = [
    -180, -84, -90, -72, 0, -70, 90, -66, 180, -84, 180, -90, -180, -90, -180, -84,
  ];

  it("reaches from edge to edge on a map that cannot show the pole", () => {
    const shape = shapeOf(mercator, antarctica);
    expect(widthOf(shape)).toBeCloseTo(WORLD, 0);
    const [placement] = tile(-180, 360).placementsOf(shape.bounds);
    if (!placement) {
      throw new Error("not placed");
    }
    const points = placed(shape, placement);
    expect(points.at(-1)?.[0]).toBeCloseTo(points[0]?.[0] ?? Number.NaN, 3);
    expect(points[5]?.[1]).toBeGreaterThan(256);
    expect(points.flat().every(Number.isFinite)).toBe(true);
  });

  it("is around the pole on its polar map", () => {
    const antarctic = new Proj4Projection(
      "+proj=stere +lat_0=-90 +lat_ts=-71 +lon_0=0 +datum=WGS84 +units=m +no_defs",
    );
    const [minX, minY, maxX, maxY] = shapeOf(antarctic, antarctica).bounds;
    expect(minX).toBeLessThan(0);
    expect(maxX).toBeGreaterThan(0);
    expect(minY).toBeLessThan(0);
    expect(maxY).toBeGreaterThan(0);
  });

  it("is not there on the map of the other pole, which has it infinitely far away", () => {
    expect(arctic.projectShape(antarctica)).toBeUndefined();
  });
});
