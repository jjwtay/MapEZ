import { Cartesian3, Cartesian4, Cartographic, Matrix4, type Scene, SceneMode } from "cesium";
import { type Plane, sideOf } from "./tracks.js";

/** What the camera of a scene sees at a moment, in the coordinates of the scene. */
export interface Sight {
  readonly mode: SceneMode;
  /** The size of the canvas, in pixels of the page. */
  readonly width: number;
  readonly height: number;
  /** Where the camera is. */
  readonly eye: Cartesian3;
  readonly place: Cartographic;
  /** Where it looks. */
  readonly ahead: Cartesian3;
  /** How far a place is to the right and down on the canvas in pixels, times its `depth`. */
  readonly across: Plane;
  readonly down: Plane;
  /** How far a place is in front of the camera. It is 1 if that makes nothing smaller. */
  readonly depth: Plane;
  /** Whether what is far away is as large as what is near, as on a flat map. */
  readonly isParallel: boolean;
  /** How many meters a pixel has where the `depth` is 1. */
  readonly pixel: number;
}

/** A part of one plane added to a part of another one. */
const mix = (one: Cartesian4, other: Cartesian4, sign: 1 | -1, scale: number): Plane => [
  (one.x + sign * other.x) * scale,
  (one.y + sign * other.y) * scale,
  (one.z + sign * other.z) * scale,
  (one.w + sign * other.w) * scale,
];

const row = (from: Matrix4, index: number): Cartesian4 =>
  Matrix4.getRow(from, index, new Cartesian4());

/** Reads the camera of a scene, or gives `undefined` while there is nothing to draw on. */
export function sightOf({ mode, camera, canvas }: Scene): Sight | undefined {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (mode === SceneMode.MORPHING || width === 0 || height === 0) {
    return undefined;
  }
  const { projectionMatrix } = camera.frustum;
  const matrix = Matrix4.multiply(projectionMatrix, camera.viewMatrix, new Matrix4());
  const depth = row(matrix, 3);
  return {
    mode,
    width,
    height,
    eye: Cartesian3.clone(camera.positionWC),
    place: Cartographic.clone(camera.positionCartographic),
    ahead: Cartesian3.clone(camera.directionWC),
    across: mix(depth, row(matrix, 0), 1, width / 2),
    down: mix(depth, row(matrix, 1), -1, height / 2),
    depth: [depth.x, depth.y, depth.z, depth.w],
    isParallel: row(projectionMatrix, 3).w === 1,
    pixel: 2 / (row(projectionMatrix, 1).y * height),
  };
}

/** A tenth of a millimeter. */
const LENGTH = 1e-4;
/** Far less than a pixel. */
const DIRECTION = 1e-8;

const isSamePlane = ([x, y, z]: Plane, [otherX, otherY, otherZ]: Plane): boolean =>
  Math.hypot(x - otherX, y - otherY, z - otherZ) <= DIRECTION * Math.hypot(x, y, z);

/**
 * Whether two sights have the same picture. CesiumJS changes the last digits of numbers also while
 * nobody touches the map.
 */
export const isSameSight = (one: Sight, other: Sight): boolean =>
  one.mode === other.mode &&
  one.width === other.width &&
  one.height === other.height &&
  Cartesian3.equalsEpsilon(one.eye, other.eye, 0, LENGTH) &&
  isSamePlane(one.across, other.across) &&
  isSamePlane(one.down, other.down) &&
  isSamePlane(one.depth, other.depth);

/** How many meters a pixel has at a distance from the camera. */
export const pixelAt = ({ pixel, isParallel }: Sight, distance: number): number =>
  isParallel ? pixel : pixel * distance;

/** The edges of the canvas, and what is in front of the camera. All in front of all planes is seen. */
export const edgesOf = (
  { across, down, depth, width, height }: Sight,
  /** How far to go on beyond each edge, as a part of the canvas. */
  margin: number,
): readonly Plane[] => {
  const plus = (plane: Plane, sign: 1 | -1, pixels: number): Plane => [
    sign * plane[0] + pixels * depth[0],
    sign * plane[1] + pixels * depth[1],
    sign * plane[2] + pixels * depth[2],
    sign * plane[3] + pixels * depth[3],
  ];
  return [
    plus(across, 1, margin * width),
    plus(across, -1, (1 + margin) * width),
    plus(down, 1, margin * height),
    plus(down, -1, (1 + margin) * height),
    depth,
  ];
};

/** Adds the pixel of a place, which has to be in front of the camera. */
export function addPixel(
  { across, down, depth }: Sight,
  x: number,
  y: number,
  z: number,
  pixels: number[],
): void {
  const far = sideOf(depth, x, y, z);
  pixels.push(sideOf(across, x, y, z) / far, sideOf(down, x, y, z) / far);
}
