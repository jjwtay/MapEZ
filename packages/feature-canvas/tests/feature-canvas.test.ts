import {
  type FeatureGeometry,
  type FeatureStyle,
  PLAIN_STYLE,
  type ShapeFeature,
} from "@mapez/client-core";
import type { LatLngAlt, Mapi } from "@mapez/mapi";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { type DrawOptions, FeatureCanvas, type LineProjector } from "../src/index.js";
import { FakeContext, type Painted } from "./fake-context.js";

/** A map with ten pixels for a degree, and 0, 0 in its corner. */
const mapi: Mapi = {
  latLngAltToContainerPoint: ({ lat, lng }: LatLngAlt) => ({ x: lng * 10, y: lat * 10 }),
};
const AREA = [0, 0, 100, 100] as const;

const feature = (id: number, geometry: FeatureGeometry): ShapeFeature => ({
  id,
  properties: { id },
  source: undefined,
  geometry,
});
const point = (id: number, lng: number, lat: number): ShapeFeature =>
  feature(id, { type: "Point", coordinates: [lng, lat] });
const line = (id: number, ...coordinates: readonly (readonly [number, number])[]): ShapeFeature =>
  feature(id, { type: "LineString", coordinates });
const square = (from: number, to: number): readonly (readonly [number, number])[] => [
  [from, from],
  [to, from],
  [to, to],
  [from, to],
  [from, from],
];
const area = (
  id: number,
  ...coordinates: readonly (readonly (readonly [number, number])[])[]
): ShapeFeature => feature(id, { type: "Polygon", coordinates });

function draw(
  features: readonly ShapeFeature[],
  style?: FeatureStyle | DrawOptions["styleOf"],
  more: Partial<DrawOptions> = {},
): { readonly canvas: FeatureCanvas; readonly painted: readonly Painted[] } {
  const canvas = new FeatureCanvas();
  const context = new FakeContext();
  const styleOf = typeof style === "function" || style === undefined ? style : () => style;
  canvas.draw(context, features, { mapi, area: AREA, styleOf, ...more });
  return { canvas, painted: context.painted };
}

const idsAt = (canvas: FeatureCanvas, x: number, y: number, tolerance?: number) =>
  canvas.featuresAt({ x, y }, tolerance).map(({ id }) => id);

describe("FeatureCanvas", () => {
  it("draws areas with their holes", () => {
    const style = { fill: "red", stroke: "blue", width: 3, dash: [2, 1], opacity: 0.5 };
    const { painted } = draw([area(1, square(1, 9), square(3, 5))], style);
    const parts = [
      [
        [10, 10],
        [90, 10],
        [90, 90],
        [10, 90],
        [10, 10],
      ],
      [
        [30, 30],
        [50, 30],
        [50, 50],
        [30, 50],
        [30, 30],
      ],
    ];
    expect(painted).toMatchObject([
      { kind: "fill", with: "red", parts, alpha: 0.5, rule: "evenodd" },
      { kind: "stroke", with: "blue", parts, alpha: 0.5, width: 3, dash: [2, 1], closed: 2 },
    ]);
  });

  it("draws lines, which have no inside", () => {
    const lines = feature(1, {
      type: "MultiLineString",
      coordinates: [
        [
          [1, 1],
          [2, 2],
        ],
        [
          [3, 3],
          [4, 4],
          [5, 3],
        ],
      ],
    });
    const { painted } = draw([lines], { fill: "red", stroke: "blue" });
    expect(painted).toMatchObject([
      {
        kind: "stroke",
        with: "blue",
        width: 1,
        dash: [],
        alpha: 1,
        closed: 0,
        join: "round",
        cap: "round",
        parts: [
          [
            [10, 10],
            [20, 20],
          ],
          [
            [30, 30],
            [40, 40],
            [50, 30],
          ],
        ],
      },
    ]);
  });

  it("does not make dashes longer with round ends", () => {
    const { painted } = draw([line(1, [1, 1], [9, 1])], { stroke: "blue", dash: [4, 4] });
    expect(painted).toMatchObject([{ cap: "butt", dash: [4, 4] }]);
  });

  it("draws points, with a size, a place and a direction", () => {
    const { painted } = draw([point(1, 5, 5)], {
      fill: "red",
      shape: "square",
      size: [20, 10],
      offset: [1, 2],
      angle: 90,
    });
    expect(painted).toMatchObject([{ kind: "fill", with: "red" }]);
    expect(painted[0]?.parts).toEqual([
      [
        [56, 42],
        [56, 62],
        [46, 62],
        [46, 42],
      ],
    ]);
  });

  it.each([
    ["circle", 1, 4],
    ["square", 1, 4],
    ["diamond", 1, 4],
    ["triangle", 1, 3],
    ["cross", 2, 2],
    ["x", 2, 2],
  ] as const)("has the shape %s", (shape, count, corners) => {
    const places = feature(1, {
      type: "MultiPoint",
      coordinates: [
        [5, 5],
        [6, 6],
      ],
    });
    const { painted } = draw([places], { shape, fill: "red", size: 8 });
    expect(painted).toHaveLength(2);
    const { parts = [] } = painted[0] ?? {};
    expect(parts).toHaveLength(count);
    expect(parts[0]).toHaveLength(corners);
    const all = parts.flat();
    expect([Math.min(...all.map(([x = 0]) => x)), Math.max(...all.map(([x = 0]) => x))]).toEqual([
      46, 54,
    ]);
    expect([
      Math.min(...all.map(([, y = 0]) => y)),
      Math.max(...all.map(([, y = 0]) => y)),
    ]).toEqual([46, 54]);
    // A cross has only lines.
    expect(painted[0]?.kind).toBe(shape === "cross" || shape === "x" ? "stroke" : "fill");
    expect(painted[0]?.with).toBe("red");
  });

  it("has a plain style, and one for each feature", () => {
    expect(draw([point(1, 5, 5)]).painted).toMatchObject([
      { with: PLAIN_STYLE.fill },
      { with: PLAIN_STYLE.stroke },
    ]);
    const features = [1, 2, 3].map((id) => point(id, id, 1));
    const { canvas, painted } = draw(features, ({ id }) =>
      id === 2 ? undefined : { fill: id === 1 ? "red" : "blue" },
    );
    expect(painted.map((one) => one.with)).toEqual(["red", "blue"]);
    expect(idsAt(canvas, 20, 10)).toEqual([]);
  });

  it("leaves the context as it was", () => {
    const context = new FakeContext();
    const canvas = new FeatureCanvas();
    const style = { fill: "red", stroke: "blue", opacity: 0.2, dash: [1], width: 9, angle: 3 };
    canvas.draw(context, [point(1, 5, 5)], { mapi, area: AREA, styleOf: () => style });
    context.beginPath();
    context.moveTo(1, 2);
    context.stroke();
    expect(context.painted.at(-1)).toMatchObject({
      with: "black",
      alpha: 1,
      width: 1,
      dash: [],
      parts: [[[1, 2]]],
    });
  });

  it("leaves out what is not in the area", () => {
    const style = { fill: "red", stroke: "blue", width: 2, size: 10 };
    const features = [
      point(1, -0.5, 5),
      point(2, -0.7, 5),
      line(3, [11, 0], [11, 5]),
      line(4, [-5, 5], [15, 5]),
      area(5, square(-5, 15)),
      area(6, square(-5, -1)),
    ];
    const { canvas } = draw(features, style);
    expect(idsAt(canvas, 0, 50, 0)).toEqual([5, 4, 1]);
    expect(draw(features.slice(1, 3), style).painted).toEqual([]);
    // Its symbol is moved into the area.
    expect(draw([point(1, -2, 5)], { ...style, offset: [20, 0] }).painted).toHaveLength(2);
    expect(draw(features.slice(5), style).painted).toEqual([]);
  });

  it("cuts shapes that go far beyond the area", () => {
    const huge = [area(1, square(-1e6, 1e6)), line(2, [-1e6, 5], [5, 5], [5, -1e6])];
    const { canvas, painted } = draw(huge, { fill: "red", stroke: "blue" });
    for (const { parts } of painted) {
      expect(parts.length).toBeGreaterThan(0);
      for (const [x = 0, y = 0] of parts.flat()) {
        expect(Math.max(Math.abs(x - 50), Math.abs(y - 50))).toBeLessThanOrEqual(150);
      }
    }
    expect(idsAt(canvas, 20, 50)).toEqual([2, 1]);
    expect(idsAt(canvas, 50, 20)).toEqual([2, 1]);
    expect(idsAt(canvas, 20, 20)).toEqual([1]);
  });

  it("leaves out the points of a shape that are far beyond the area, unless they are large", () => {
    const places = feature(1, {
      type: "MultiPoint",
      coordinates: [
        [-500, 5],
        [5, 5],
        [500, 5],
      ],
    });
    expect(draw([places], { fill: "red", size: 8 }).painted).toHaveLength(1);
    expect(draw([places], { fill: "red", size: 20_000 }).painted).toHaveLength(3);
  });

  it("cuts a line that leaves and comes back into parts", () => {
    const { painted } = draw([line(1, [5, 5], [5, 1e6], [7, 1e6], [7, 5])], { stroke: "blue" });
    expect(painted[0]?.parts).toEqual([
      [
        [50, 50],
        [50, 200],
      ],
      [
        [70, 200],
        [70, 50],
      ],
    ]);
    const turned = draw([line(1, [5, 5], [5, 25], [7, 5])], { stroke: "blue" }).painted;
    expect(turned[0]?.parts).toEqual([
      [
        [50, 50],
        [50, 200],
      ],
      [
        [55, 200],
        [70, 50],
      ],
    ]);
  });

  it("does not draw each corner when many are at the same pixel", () => {
    const many = Array.from({ length: 1000 }, (_, index) => [5 + index / 1e4, 5] as const);
    const { painted } = draw([line(1, ...many)], { stroke: "blue" });
    const [part = []] = painted[0]?.parts ?? [];
    expect(part.length).toBeLessThan(5);
    expect(part[0]).toEqual([50, 50]);
    expect(part.at(-1)).toEqual([50.999, 50]);
    // What can be seen stays, and so do all points.
    const bent = line(1, [5, 5], [5.1, 5.1], [5.2, 5], [5.3, 5.1]);
    expect(draw([bent], { stroke: "blue" }).painted[0]?.parts[0]).toHaveLength(4);
    const close = feature(1, {
      type: "MultiPoint",
      coordinates: [
        [5, 5],
        [5.01, 5],
        [5.02, 5],
      ],
    });
    expect(draw([close], { fill: "red" }).painted).toHaveLength(3);
  });

  it("leaves out places that the map cannot show", () => {
    const broken: Mapi = {
      latLngAltToContainerPoint: ({ lat, lng }) =>
        lng === 3 ? { x: Number.NaN, y: Number.NaN } : { x: lng * 10, y: lat * 10 },
    };
    const features = [
      point(1, 3, 3),
      line(2, [1, 1], [2, 1], [3, 1], [4, 1], [5, 1]),
      area(3, [
        [1, 1],
        [3, 1],
        [5, 1],
        [5, 5],
        [1, 1],
      ]),
    ];
    const { painted } = draw(features, { stroke: "blue" }, { mapi: broken });
    expect(painted.map(({ parts }) => parts)).toEqual([
      [
        [
          [10, 10],
          [20, 10],
        ],
        [
          [40, 10],
          [50, 10],
        ],
      ],
      [
        [
          [10, 10],
          [50, 10],
          [50, 50],
          [10, 10],
        ],
      ],
    ]);
  });

  it("draws again where the map shows the world again", () => {
    const { canvas, painted } = draw(
      [point(1, 1, 5)],
      { fill: "red" },
      {
        turns: [0, 1],
        area: [0, 0, 4000, 100],
      },
    );
    expect(painted).toHaveLength(2);
    expect(idsAt(canvas, 10, 50)).toEqual([1]);
    expect(idsAt(canvas, 3610, 50)).toEqual([1]);
    const wide = draw([area(1, square(0, 370))], { fill: "red" }, { turns: [0, 1] }).canvas;
    expect(idsAt(wide, 50, 50)).toEqual([1]);
    const twice = { turns: [0, 1], area: [0, 0, 4000, 100] } as const;
    expect(idsAt(draw([area(1, square(0, 370))], { fill: "red" }, twice).canvas, 3650, 50)).toEqual(
      [1],
    );
  });
});

describe("a map that gives the pixels of whole lines", () => {
  type Line = Parameters<LineProjector["linesOf"]>[0];
  const pixelsOf = (corners: Line): number[] =>
    corners.flatMap(([lng, lat]) => [lng * 10, lat * 10]);
  /** What is to the right of 50 is out of sight. */
  const half: LineProjector = {
    pointsOf: (points) => pixelsOf(points.filter(([lng]) => lng <= 5)),
    linesOf: (corners) => [pixelsOf(corners.filter(([lng]) => lng <= 5)), []],
    areasOf: (ring) =>
      ring.every(([lng]) => lng <= 5)
        ? { rings: [pixelsOf(ring)] }
        : {
            rings: [pixelsOf(ring.map(([lng, lat]) => [Math.min(5, lng), lat]))],
            edges: [pixelsOf(ring.filter(([lng]) => lng <= 5))],
          },
  };
  const style = { fill: "red", stroke: "blue", width: 2, size: 4 };
  // It starts on the side that is out of sight.
  const shape = area(1, [
    [8, 1],
    [8, 9],
    [1, 9],
    [1, 1],
    [8, 1],
  ]);

  it("has no edge where an area only ends because the rest is out of sight", () => {
    const { canvas, painted } = draw([shape], style, { mapi: half });
    expect(painted).toMatchObject([
      {
        kind: "fill",
        closed: 1,
        parts: [
          [
            [50, 10],
            [50, 90],
            [10, 90],
            [10, 10],
            [50, 10],
          ],
        ],
      },
      {
        kind: "stroke",
        closed: 0,
        parts: [
          [
            [10, 90],
            [10, 10],
          ],
        ],
      },
    ]);
    expect(idsAt(canvas, 30, 50)).toEqual([1]);
    expect(idsAt(canvas, 60, 50)).toEqual([]);
    const edge = draw([shape], { stroke: "blue" }, { mapi: half }).canvas;
    expect(idsAt(edge, 10, 50)).toEqual([1]);
    expect(idsAt(edge, 50, 50)).toEqual([]);
  });

  it("has the whole edge of a ring that is in sight", () => {
    const hole = square(2, 4);
    const { canvas, painted } = draw(
      [area(1, square(1, 5), hole)],
      { stroke: "blue" },
      { mapi: half },
    );
    expect(painted).toMatchObject([{ kind: "stroke", closed: 2 }]);
    expect(idsAt(canvas, 30, 20)).toEqual([1]);
    const mixed = draw(
      [feature(1, { type: "Polygon", coordinates: [square(1, 8), hole.slice(0, 4)] })],
      { stroke: "blue" },
      { mapi: half },
    );
    const [{ parts } = { parts: [] }] = mixed.painted;
    expect(parts.at(-1)).toEqual([
      [20, 20],
      [40, 20],
      [40, 40],
      [20, 40],
      [20, 20],
    ]);
  });

  it("has points and parts of lines", () => {
    const places = feature(1, {
      type: "MultiPoint",
      coordinates: [
        [2, 2],
        [8, 8],
      ],
    });
    const many = Array.from({ length: 1000 }, (_, index) => [3 + index / 1e4, 5] as const);
    const features = [places, line(2, ...many, [4, 5], [9, 5]), line(3, [8, 1], [9, 1])];
    const { canvas, painted } = draw(features, style, { mapi: half, turns: [0, 1] });
    expect(idsAt(canvas, 20, 20)).toEqual([1]);
    expect(idsAt(canvas, 80, 80)).toEqual([]);
    // A line of one corner is none, and the map says itself where the world is there again.
    const lines = painted.filter(({ cap, kind }) => kind === "stroke" && cap === "round");
    expect(lines.at(-1)?.parts).toHaveLength(1);
    expect(painted.filter(({ kind }) => kind === "fill")).toHaveLength(1);
    expect(lines.at(-1)?.parts[0]?.length).toBeLessThan(6);
    expect(lines.at(-1)?.parts[0]?.at(-1)).toEqual([40, 50]);
  });

  it("still cuts what goes far beyond the area", () => {
    const flat: LineProjector = {
      pointsOf: pixelsOf,
      linesOf: (corners) => [pixelsOf(corners)],
      areasOf: (ring) => ({ rings: [pixelsOf(ring)], edges: [pixelsOf(ring)] }),
    };
    const { painted } = draw([area(1, square(-1e6, 1e6)), area(2, square(1, 1e6))], style, {
      mapi: flat,
    });
    for (const [x = 0, y = 0] of painted.flatMap(({ parts }) => parts.flat())) {
      expect(Math.max(Math.abs(x - 50), Math.abs(y - 50))).toBeLessThanOrEqual(150);
    }
    expect(painted).toHaveLength(4);
  });
});

describe("featuresAt of FeatureCanvas", () => {
  it("has nothing before the first drawing, and only what is in the last", () => {
    const canvas = new FeatureCanvas();
    expect(canvas.featuresAt({ x: 1, y: 1 })).toEqual([]);
    const options = { mapi, area: AREA };
    canvas.draw(new FakeContext(), [point(1, 1, 1)], options);
    canvas.draw(new FakeContext(), [point(2, 5, 5)], options);
    expect(idsAt(canvas, 10, 10)).toEqual([]);
    expect(idsAt(canvas, 50, 50)).toEqual([2]);
  });

  it("has the topmost first", () => {
    const { canvas } = draw([area(1, square(1, 9)), point(2, 5, 5), point(3, 5.2, 5)]);
    expect(idsAt(canvas, 51, 50)).toEqual([3, 2, 1]);
    expect(idsAt(canvas, 80, 80)).toEqual([1]);
  });

  it("knows the holes of areas", () => {
    const { canvas } = draw([area(1, square(1, 9), square(3, 7))], { fill: "red" });
    expect(idsAt(canvas, 20, 20)).toEqual([1]);
    expect(idsAt(canvas, 50, 50)).toEqual([]);
    expect(idsAt(canvas, 31, 50)).toEqual([]);
    expect(idsAt(canvas, 92, 50)).toEqual([]);
  });

  it("has an area with its stroke, and without a fill only that", () => {
    const shape = area(1, square(2, 8));
    const both = draw([shape], { fill: "transparent", stroke: "blue", width: 6 }).canvas;
    expect(idsAt(both, 50, 50)).toEqual([1]);
    expect(idsAt(both, 82.5, 50)).toEqual([1]);
    expect(idsAt(both, 84, 50)).toEqual([]);
    const edge = draw([shape], { stroke: "blue", width: 2 }).canvas;
    expect(idsAt(edge, 50, 50)).toEqual([]);
    expect(idsAt(edge, 77, 50)).toEqual([1]);
    expect(idsAt(edge, 75, 50)).toEqual([]);
    expect(idsAt(edge, 75, 50, 5)).toEqual([1]);
    // Its last edge goes back to the first corner, also when that is not there again.
    const open = draw([area(1, square(2, 8).slice(0, 4))], { stroke: "blue", width: 2 }).canvas;
    expect(idsAt(open, 20, 50)).toEqual([1]);
  });

  it("has lines within their width and a tolerance", () => {
    const { canvas } = draw([line(1, [1, 5], [9, 5])], { stroke: "blue", width: 4 });
    expect(idsAt(canvas, 50, 54.9)).toEqual([1]);
    expect(idsAt(canvas, 50, 55.1)).toEqual([]);
    expect(idsAt(canvas, 50, 52.1, 0)).toEqual([]);
    expect(idsAt(canvas, 94, 50)).toEqual([1]);
    expect(idsAt(canvas, 96, 50)).toEqual([]);
    // It ends where it ends, and does not go back to its start.
    const bent = draw([line(1, [1, 1], [3, 1], [9, 9])], { stroke: "blue" }).canvas;
    expect(idsAt(bent, 20, 10)).toEqual([1]);
    expect(idsAt(bent, 80, 10)).toEqual([]);
    expect(idsAt(bent, 50, 50)).toEqual([]);
    // From afar, all of it can be at one pixel.
    const tiny = draw([line(1, [5, 5], [5, 5])], { stroke: "blue" }).canvas;
    expect(idsAt(tiny, 50, 50)).toEqual([1]);
  });

  it("has points by their size, direction and place", () => {
    const circle = draw([point(1, 5, 5)], { fill: "red", size: 20 }).canvas;
    expect(idsAt(circle, 62, 50)).toEqual([1]);
    expect(idsAt(circle, 64, 50)).toEqual([]);
    expect(idsAt(circle, 50, 62)).toEqual([1]);
    expect(idsAt(circle, 50, 64)).toEqual([]);
    expect(idsAt(circle, 59.5, 59.5)).toEqual([]);
    const long = { fill: "red", size: [40, 4], shape: "square" } as const;
    expect(idsAt(draw([point(1, 5, 5)], long).canvas, 69, 50, 0)).toEqual([1]);
    const turned = draw([point(1, 5, 5)], { ...long, angle: 90, offset: [10, 0] }).canvas;
    expect(idsAt(turned, 60, 69, 0)).toEqual([1]);
    expect(idsAt(turned, 69, 50, 0)).toEqual([]);
    expect(idsAt(turned, 50, 50, 0)).toEqual([]);
    // To the right is down for what was on the right.
    const tilted = draw([point(1, 5, 5)], { ...long, angle: 30 }).canvas;
    expect(idsAt(tilted, 65, 58.7, 0)).toEqual([1]);
    expect(idsAt(tilted, 65, 41.3, 0)).toEqual([]);
    const corner = draw([point(1, 5, 5)], { fill: "red", size: 20, shape: "square", angle: 45 });
    expect(idsAt(corner.canvas, 64, 50, 0)).toEqual([1]);
    const moved = draw([point(1, 5, 5)], { fill: "red", size: 10, offset: [30, 0] }).canvas;
    expect(idsAt(moved, 80, 50, 0)).toEqual([1]);
  });

  it.each([
    // The place, and whether each of the shapes is there.
    [[0, 0], { circle: true, square: true, diamond: true, triangle: true, cross: true, x: true }],
    [[9, 9], { circle: false, square: true, diamond: false, triangle: true, cross: true, x: true }],
    [
      [6, -6],
      { circle: true, square: true, diamond: false, triangle: false, cross: true, x: true },
    ],
    [[4, 4], { circle: true, square: true, diamond: true, triangle: true, cross: true, x: true }],
    [[9, 0], { circle: true, square: true, diamond: true, triangle: false, cross: true, x: true }],
  ] as const)("is as exact as the shape of a symbol, at %j", ([x, y], shapes) => {
    const found = Object.keys(shapes).map((shape) => {
      const style = { fill: "red", size: 20, shape: shape as FeatureStyle["shape"] };
      return [shape, idsAt(draw([point(1, 5, 5)], style).canvas, 50 + x, 50 + y, 0).length > 0];
    });
    expect(Object.fromEntries(found)).toEqual(shapes);
  });

  it("has what is drawn, also when nothing of it is seen", () => {
    expect(idsAt(draw([point(1, 5, 5)], {}).canvas, 50, 50)).toEqual([]);
    expect(idsAt(draw([line(1, [1, 5], [9, 5])], {}).canvas, 50, 50)).toEqual([]);
    expect(idsAt(draw([point(1, 5, 5)], { fill: "transparent" }).canvas, 50, 50)).toEqual([1]);
  });

  it("gives the features of the app", () => {
    interface Road extends ShapeFeature {
      readonly lanes: number;
    }
    expectTypeOf(new FeatureCanvas<Road>().featuresAt).returns.toEqualTypeOf<readonly Road[]>();
  });
});

describe("the pictures of points", () => {
  class FakeImage extends EventTarget {
    static readonly all: FakeImage[] = [];
    crossOrigin: string | null = null;
    src = "";
    constructor() {
      super();
      FakeImage.all.push(this);
    }
  }

  beforeEach(() => {
    FakeImage.all.length = 0;
    vi.stubGlobal("Image", FakeImage);
  });
  afterEach(() => vi.unstubAllGlobals());

  const picture = {
    picture: "https://img.example/a.svg",
    size: [20, 10],
    fill: "red",
    stroke: "red",
    width: 4,
  } as const;
  const options = { mapi, area: AREA, styleOf: (): FeatureStyle => picture };

  it("need no color", async () => {
    const onChange = vi.fn<() => void>();
    const canvas = new FeatureCanvas({ onChange });
    const context = new FakeContext();
    const style: FeatureStyle = { picture: picture.picture };
    const styleOf = (): FeatureStyle => style;
    canvas.draw(context, [point(1, 5, 5)], { ...options, styleOf });
    FakeImage.all[0]?.dispatchEvent(new Event("load"));
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    canvas.draw(context, [point(1, 5, 5)], { ...options, styleOf });
    expect(context.painted).toMatchObject([{ kind: "picture" }]);
    expect(idsAt(canvas, 50, 50)).toEqual([1]);
    // Lines and areas have none.
    canvas.draw(context, [line(2, [0, 0], [9, 9])], { ...options, styleOf });
    expect(idsAt(canvas, 50, 50)).toEqual([]);
  });

  it("are drawn once they are there, and loaded once", async () => {
    const onChange = vi.fn<() => void>();
    const canvas = new FeatureCanvas({ onChange });
    const context = new FakeContext();
    canvas.draw(context, [point(1, 5, 5), point(2, 6, 6)], options);
    expect(context.painted).toEqual([]);
    expect(idsAt(canvas, 59, 50, 0)).toEqual([1]);
    // It is not round.
    expect(idsAt(canvas, 59, 54, 0)).toEqual([1]);
    // The stroke is only for a shape in its place.
    expect(idsAt(canvas, 39, 50, 0)).toEqual([]);
    expect(FakeImage.all).toMatchObject([{ src: picture.picture, crossOrigin: "anonymous" }]);
    FakeImage.all[0]?.dispatchEvent(new Event("load"));
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    canvas.draw(context, [point(1, 5, 5)], options);
    expect(FakeImage.all).toHaveLength(1);
    expect(context.painted).toMatchObject([
      {
        kind: "picture",
        with: picture.picture,
        parts: [
          [
            [40, 45],
            [60, 45],
            [60, 55],
            [40, 55],
          ],
        ],
      },
    ]);
  });

  it("have a shape in their place when they cannot be loaded", async () => {
    const onChange = vi.fn<() => void>();
    const canvas = new FeatureCanvas({ onChange });
    const context = new FakeContext();
    canvas.draw(context, [point(1, 5, 5)], options);
    FakeImage.all[0]?.dispatchEvent(new Event("error"));
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    canvas.draw(context, [point(1, 5, 5)], options);
    expect(context.painted).toMatchObject([{ kind: "fill" }, { kind: "stroke" }]);
  });

  it("are loaded without images in a web worker", async () => {
    vi.stubGlobal("Image", undefined);
    vi.stubGlobal("fetch", async () => new Response("png"));
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1 }));
    const onChange = vi.fn<() => void>();
    const canvas = new FeatureCanvas({ onChange });
    const context = new FakeContext();
    canvas.draw(context, [point(1, 5, 5)], options);
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    canvas.draw(context, [point(1, 5, 5)], options);
    expect(context.painted).toMatchObject([{ kind: "picture", with: "bitmap" }]);
  });
});
