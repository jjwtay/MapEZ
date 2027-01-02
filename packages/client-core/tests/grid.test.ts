import { webMercatorQuad, worldCrs84Quad } from "@wmts-ts/grid";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  DEGREES,
  fittingGrid,
  fittingTiles,
  type GridLevel,
  type MapGrid,
  mapGrid,
  misfit,
  type TileGrid,
  WEB_MERCATOR,
} from "../src/index.js";

const HALF = 20037508.342789244;

/** Levels of web mercator at some zooms. */
const levels = (
  zooms: readonly number[],
  {
    size = 256,
    corner = [-HALF, HALF],
  }: { readonly size?: number; readonly corner?: readonly [number, number] } = {},
): readonly GridLevel[] =>
  zooms.map((zoom) => ({
    id: `L${zoom}`,
    resolution: (2 * HALF) / 256 / 2 ** zoom,
    corner,
    tileSize: [size, size],
  }));

const grid = (id: string, own: readonly GridLevel[], crs = "EPSG:3857"): TileGrid => ({
  id,
  crs,
  levels: own,
});

/** The level, the column and the row of a tile of a map. */
function tileAt(
  own: readonly GridLevel[],
  [x, y, z]: readonly [number, number, number],
  map: MapGrid = WEB_MERCATOR,
): readonly unknown[] | undefined {
  const tile = fittingTiles(map, own)?.tileOf({ x, y, z });
  return tile && [tile.level.id, tile.column, tile.row];
}

describe("mapGrid", () => {
  it("has pixels of half the size at each zoom, from the same corner", () => {
    const map = mapGrid({
      crs: "EPSG:28992",
      corner: [-285401.92, 903401.92],
      resolution: 3440.64,
    });
    expect(map.crs).toBe("EPSG:28992");
    expect(map.at(0)).toEqual({ corner: [-285401.92, 903401.92], resolution: 3440.64 });
    expect(map.at(3).resolution).toBe(430.08);
  });

  it("is there for the systems that most maps have", () => {
    expect(WEB_MERCATOR.crs).toBe("EPSG:3857");
    expect(WEB_MERCATOR.at(1).resolution).toBeCloseTo(78271.51696402048, 6);
    expect(WEB_MERCATOR.at(1).corner).toEqual([-HALF, HALF]);
    expect(DEGREES.crs).toBe("EPSG:4326");
    expect(DEGREES.at(1)).toEqual({ corner: [-180, 90], resolution: 0.3515625 });
  });
});

describe("fittingTiles", () => {
  it("finds the level of each zoom by the size of its pixels", () => {
    const tiles = fittingTiles(WEB_MERCATOR, levels([5, 2, 3, 4]));
    expect(tiles).toMatchObject({ tileSize: [256, 256], minZoom: 2, maxZoom: 5 });
    expect(tileAt(levels([5, 2, 3, 4]), [1, 2, 3])).toEqual(["L3", 1, 2]);
    expect(tileAt(levels([2, 3]), [1, 2, 4])).toBeUndefined();
  });

  it("takes the grids of wmts-ts", () => {
    expectTypeOf<typeof webMercatorQuad>().toExtend<TileGrid>();
    expect(fittingTiles(WEB_MERCATOR, webMercatorQuad.levels)).toMatchObject({
      minZoom: 0,
      maxZoom: 24,
    });
    expect(fittingTiles(DEGREES, worldCrs84Quad.levels)).toMatchObject({ minZoom: 0 });
  });

  it("knows the same sizes and corners when they are rounded", () => {
    const rounded = levels([19], { corner: [-20037508, 20037508] }).map((level) =>
      Object.assign(level, { resolution: Number(level.resolution.toPrecision(6)) }),
    );
    expect(tileAt(rounded, [7, 8, 19])).toEqual(["L19", 7, 8]);
  });

  it("does not take nearly the same size, or a corner in the middle of a tile", () => {
    const off = levels([3]).map((level) =>
      Object.assign(level, { resolution: level.resolution * 1.005 }),
    );
    expect(fittingTiles(WEB_MERCATOR, off)).toBeUndefined();
    expect(
      fittingTiles(WEB_MERCATOR, levels([3], { corner: [-HALF + 1e6, HALF] })),
    ).toBeUndefined();
    expect(
      fittingTiles(WEB_MERCATOR, levels([3], { corner: [-HALF, HALF - 1e6] })),
    ).toBeUndefined();
    expect(fittingTiles(WEB_MERCATOR, levels([3], { corner: [Number.NaN, 0] }))).toBeUndefined();
    expect(fittingTiles(WEB_MERCATOR, [])).toBeUndefined();
  });

  it("counts from the first tile of the level, and has none before it", () => {
    const quarter = levels([3], { corner: [0, 0] });
    expect(tileAt(quarter, [4, 4, 3])).toEqual(["L3", 0, 0]);
    expect(tileAt(quarter, [6, 5, 3])).toEqual(["L3", 2, 1]);
    expect(tileAt(quarter, [3, 4, 3])).toBeUndefined();
    expect(tileAt(quarter, [4, 3, 3])).toBeUndefined();
  });

  it("has none after the last one, if the level says how many it has", () => {
    const small = levels([3]).map((level) => Object.assign(level, { size: [2, 1] as const }));
    expect(tileAt(small, [1, 0, 3])).toEqual(["L3", 1, 0]);
    expect(tileAt(small, [2, 0, 3])).toBeUndefined();
    expect(tileAt(small, [1, 1, 3])).toBeUndefined();
  });

  it("ends at a level that is missing, and has tiles of one size", () => {
    expect(fittingTiles(WEB_MERCATOR, levels([1, 2, 4]))).toMatchObject({ minZoom: 1, maxZoom: 2 });
    const mixed = [...levels([1, 2]), ...levels([3], { size: 512 })];
    expect(fittingTiles(WEB_MERCATOR, mixed)).toMatchObject({ maxZoom: 2 });
    expect(fittingTiles(WEB_MERCATOR, levels([1, 2], { size: 512 }))).toMatchObject({
      tileSize: [512, 512],
      minZoom: 1,
    });
  });
});

describe("fittingGrid", () => {
  it("finds the grid with the most zooms in the system of the map", () => {
    const few = grid("few", levels([0, 1]));
    const many = grid("many", levels([2, 3, 4, 5]));
    const other = grid("other", levels([0, 1, 2, 3, 4, 5]), "EPSG:28992");
    expect(fittingGrid(WEB_MERCATOR, [few, many, other])).toMatchObject({
      id: "many",
      tiles: { minZoom: 2, maxZoom: 5 },
    });
    expect(fittingGrid(WEB_MERCATOR, [many, few])?.id).toBe("many");
    expect(fittingGrid(WEB_MERCATOR, [other])).toBeUndefined();
  });

  it("knows other names of the same system", () => {
    const old = mapGrid({
      crs: "EPSG:900913",
      corner: [-HALF, HALF],
      resolution: (2 * HALF) / 256,
    });
    expect(fittingGrid(old, [grid("web", levels([0, 1]))])?.id).toBe("web");
    expect(fittingGrid(DEGREES, [worldCrs84Quad])?.id).toBe(worldCrs84Quad.id);
  });

  it("finds none for a map whose system has no name", () => {
    const map: MapGrid = { crs: undefined, at: WEB_MERCATOR.at };
    expect(
      fittingGrid(map, [grid("web", levels([0])), grid("none", levels([0]), "")]),
    ).toBeUndefined();
  });
});

describe("misfit", () => {
  it("says which systems there are", () => {
    const grids = [grid("rd", [], "EPSG:28992"), grid("utm", [], "EPSG:25831")];
    expect(misfit(WEB_MERCATOR, "roads", grids).message).toBe(
      'The layer "roads" has no tiles for a map in EPSG:3857, only in EPSG:28992 (rd) and EPSG:25831 (utm)',
    );
    expect(misfit({ crs: undefined, at: WEB_MERCATOR.at }, "roads", grids).message).toMatch(
      "for a map in another system, only",
    );
  });

  it("says what the map needs when only the zooms are others", () => {
    const own = [0.5625000000000006, 0.28125].map((resolution, index) => ({
      id: String(index),
      resolution,
      corner: [-180, 90] as const,
      tileSize: [256, 256] as const,
    }));
    expect(misfit(DEGREES, "roads", [grid("north", own, "CRS:84")]).message).toBe(
      'The tiles of "roads" do not fit to the zooms of the map, which begin with 0.703125 units per pixel. Give the map a CRS with the resolutions of "north" (0.5625, 0.28125) and its origin (-180, 90)',
    );
  });

  it("has several maps, when one can have any of them", () => {
    const maps = [DEGREES, WEB_MERCATOR];
    expect(misfit(maps, "roads", [grid("rd", [], "EPSG:28992")]).message).toBe(
      'The layer "roads" has no tiles for a map in EPSG:4326 or EPSG:3857, only in EPSG:28992 (rd)',
    );
    // Such a map cannot be given another reference system.
    const own = levels([0, 1]).map(({ id, corner, tileSize, resolution }) => ({
      id,
      corner,
      tileSize,
      resolution: resolution * 0.8,
    }));
    expect(misfit(maps, "roads", [grid("rd", [], "EPSG:28992"), grid("odd", own)]).message).toBe(
      'The tiles of "roads" do not fit to the zooms of the map, which begin with 156543.033928 units per pixel in EPSG:3857. Those of "odd" have 125234.427142, 62617.2135712',
    );
  });
});
