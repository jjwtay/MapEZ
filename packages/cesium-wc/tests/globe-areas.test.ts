// @vitest-environment jsdom
import { type Box, FeatureStore } from "@mapez/client-core";
import type { LineProjector } from "@mapez/feature-canvas";
import type * as Cesium from "cesium";
import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  GeographicProjection,
  Math as CesiumMath,
  SceneMode,
  OrthographicFrustum,
  WebMercatorProjection,
} from "cesium";
import { describe, expect, it } from "vitest";
import { Ground } from "../src/internal/globe/ground.js";
import { GroundProjector } from "../src/internal/globe/projector.js";
import { sightOf } from "../src/internal/globe/sight.js";
import { viewOf } from "../src/internal/globe/view.js";
import { FakeWidget } from "./fake-widget.js";

type Corner = readonly [lng: number, lat: number];

/** Numbers that are the same in each run. */
let seed = 7;
const random = (from: number, to: number): number => {
  seed = (seed * 16_807) % 2_147_483_647;
  return from + ((to - from) * seed) / 2_147_483_647;
};

const ringOf = (west: number, south: number, east: number, north: number): readonly Corner[] => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];

function projectorFor(widget: FakeWidget): LineProjector {
  const scene = widget.scene as unknown as Cesium.Scene;
  const sight = sightOf(scene);
  if (!sight) throw new Error("Expected a sight");
  return new GroundProjector(sight, { ground: new Ground(scene), base: 0 });
}

/** Whether a pixel is in rings. */
function isIn(rings: readonly (readonly number[])[], x: number, y: number): boolean {
  let result = false;
  for (const ring of rings) {
    for (let index = 0; index < ring.length; index += 2) {
      const [x1 = 0, y1 = 0] = [ring.at(index - 2), ring.at(index - 1)];
      const [x2 = 0, y2 = 0] = [ring[index], ring[index + 1]];
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) {
        result = !result;
      }
    }
  }
  return result;
}

/** The place at a pixel, as CesiumJS has it, or `undefined` in the sky. */
function placeAt(widget: FakeWidget, x: number, y: number): Corner | undefined {
  const at = widget.camera.pickEllipsoid(new Cartesian2(x, y));
  const place = at && Cartographic.fromCartesian(at);
  return place && [CesiumMath.toDegrees(place.longitude), CesiumMath.toDegrees(place.latitude)];
}

/** Whether a camera without perspective looks at a pixel from below the ground. */
function isBelowGround({ camera, scene }: FakeWidget, x: number, y: number): boolean {
  const from = camera.getPickRay(new Cartesian2(x, y))?.origin;
  return (
    scene.mode === SceneMode.SCENE3D &&
    Cartographic.fromCartesian(from ?? camera.position).height < 0
  );
}

/** Compares random boxes with what CesiumJS says about the pixels. */
function wrongPixels(widget: FakeWidget): readonly unknown[] {
  const projector = projectorFor(widget);
  const middle = placeAt(widget, 400, 300) ?? [0, 0];
  const size = 10 ** random(-3, 2);
  // Where the map ends.
  const pole = widget.scene.mapProjection instanceof WebMercatorProjection ? 85 : 90;
  const [west, south] = [
    Math.max(-180, middle[0] - random(0, 2) * size),
    Math.max(-pole, middle[1] - random(0, 2) * size),
  ];
  const [east, north] = [
    Math.min(180, west + random(0.5, 3) * size),
    Math.min(pole, south + random(0.5, 3) * size),
  ];
  const { rings } = projector.areasOf(ringOf(west, south, east, north));
  const isInBox = (x: number, y: number): boolean => {
    const [lng, lat] = placeAt(widget, x, y) ?? [999, 999];
    return lng >= west && lng <= east && lat >= south && lat <= north;
  };
  return Array.from({ length: 80 }, () => [random(0, 800), random(0, 600)] as const).flatMap(
    ([x, y]) => {
      const is = isInBox(x, y);
      // Close to an edge, neither is exact.
      const isAtEdge = [-2, 0, 2].some((by) =>
        [-2, 0, 2].some((down) => isInBox(x + by, y + down) !== is),
      );
      return isAtEdge || isBelowGround(widget, x, y) || isIn(rings, x, y) === is
        ? []
        : [{ box: [west, south, east, north], x, y, is }];
    },
  );
}

const ROUNDS = Array.from({ length: 60 });

const lookAnywhere = (widget: FakeWidget): string => {
  const [lat, lng, height] = [random(-90, 90), random(-180, 180), 100 * 400_000 ** random(0, 1)];
  const [pitch, heading] = [random(-90, 0), random(0, 360)];
  widget.lookAt(lat, lng, height, pitch, heading);
  return [lat, lng, height, pitch, heading].map((value) => value.toFixed(3)).join(" ");
};

/** What is loaded for what the camera sees. */
async function partsFor(widget: FakeWidget): Promise<readonly Box[]> {
  const scene = widget.scene as unknown as Cesium.Scene;
  const sight = sightOf(scene);
  const boxes: Box[] = [];
  const store = new FeatureStore({
    isSimplified: true,
    load: async function* ({ box }) {
      boxes.push(box);
      yield [];
    },
  });
  if (sight) await store.load(viewOf(sight, new Ground(scene), 0, undefined));
  return boxes;
}

/** The places that are seen and not loaded, and whether too much is loaded. */
async function wrongParts(widget: FakeWidget): Promise<readonly unknown[]> {
  const boxes = await partsFor(widget);
  const places = Array.from({ length: 120 }, (_, index) =>
    placeAt(widget, (index % 12) * 72.7, Math.floor(index / 12) * 66.5),
  ).filter((place) => place !== undefined);
  const missing = places.filter(
    ([lng, lat]) =>
      Math.abs(lat) < 85 &&
      !boxes.some(
        ([west, south, east, north]) =>
          lng >= west - 1e-9 && lng <= east + 1e-9 && lat >= south - 1e-9 && lat <= north + 1e-9,
      ),
  );
  return [...missing, ...(boxes.length > 64 ? [boxes.length] : [])];
}

describe("what is loaded", () => {
  it("is all that is seen, in not too many parts", async () => {
    const wrong = await Promise.all(
      ROUNDS.map(async () => {
        const widget = new FakeWidget(document.createElement("div"));
        const look = lookAnywhere(widget);
        return (await wrongParts(widget)).map((one) => ({ look, one }));
      }),
    );
    expect(wrong.flat().slice(0, 5)).toEqual([]);
  });

  it.each([new GeographicProjection(), new WebMercatorProjection()])(
    "is that on a flat map too",
    async (projection) => {
      const wrong = await Promise.all(
        ROUNDS.map(async (_, index) => {
          const widget = new FakeWidget(document.createElement("div"));
          const place = [random(-180, 180), random(-80, 80)] as const;
          const size = 1000 * 20_000 ** random(0, 1);
          widget[index % 2 === 0 ? "flatten" : "tilt"](projection, place, size);
          return (await wrongParts(widget)).map((one) => ({ index, place, size, one }));
        }),
      );
      expect(wrong.flat().slice(0, 5)).toEqual([]);
    },
  );
});

it("has areas where CesiumJS has them, from anywhere", () => {
  const widget = new FakeWidget(document.createElement("div"));
  const wrong = ROUNDS.flatMap(() => {
    const look = lookAnywhere(widget);
    return wrongPixels(widget).map((one) => ({ look, one }));
  });
  expect(wrong.slice(0, 3)).toEqual([]);
  expect(wrong).toHaveLength(0);
});

it("has them for a camera without perspective", () => {
  const widget = new FakeWidget(document.createElement("div"));
  const wrong = ROUNDS.flatMap(() => {
    const look = lookAnywhere(widget);
    // As CesiumJS does it: the width is the distance to what the camera looks at.
    const at = widget.camera.pickEllipsoid(new Cartesian2(400, 300));
    const width = at ? Cartesian3.distance(at, widget.camera.positionWC) : 1e6;
    widget.camera.frustum = new OrthographicFrustum({ width, aspectRatio: 800 / 600 });
    return wrongPixels(widget).map((one) => ({ look, width, one }));
  });
  expect(wrong.slice(0, 3)).toEqual([]);
  expect(wrong).toHaveLength(0);
});

it.each([new GeographicProjection(), new WebMercatorProjection()])(
  "has them on a flat map",
  (projection) => {
    const wrong = ROUNDS.flatMap((_, index) => {
      const widget = new FakeWidget(document.createElement("div"));
      const place = [random(-180, 180), random(-80, 80)] as const;
      const size = 1000 * 20_000 ** random(0, 1);
      widget[index % 2 === 0 ? "flatten" : "tilt"](projection, place, size);
      return wrongPixels(widget).map((one) => ({ index, place, size, one }));
    });
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(wrong).toHaveLength(0);
  },
);
