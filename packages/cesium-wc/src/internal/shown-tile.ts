import { type MapPoint, type PartOfImage, pointIn } from "@mapez/client-core";
import type { LatLngAlt } from "@mapez/mapi";
import {
  BoundingSphere,
  Cartesian3,
  Cartographic,
  type CesiumWidget,
  GeographicTilingScheme,
  type Globe,
  PerspectiveFrustum,
  Rectangle,
  type Scene,
  SceneMode,
} from "cesium";
import { boxOf, type GlobeTile, type ServerImageryProvider } from "./server-imagery-provider.js";

/** A tile, and a place in it. */
export interface PlaceInTile {
  readonly tile: GlobeTile;
  readonly at: PartOfImage;
  /** The same as a place on a map that has the pixels of the tile. */
  readonly place: MapPoint;
}

/** The ground has no more levels than this. */
const MAX_LEVEL = 30;

/** How many meters a pixel has on an area of the ground, where that is nearest to the camera. */
function metersPerPixel(scene: Scene, { west, south, east, north }: Rectangle): number {
  const { camera, canvas, drawingBufferWidth, drawingBufferHeight } = scene;
  const { frustum, positionCartographic: eye } = camera;
  if (!(frustum instanceof PerspectiveFrustum)) {
    // All of a flat map has one scale.
    return camera.getPixelSize(new BoundingSphere(), drawingBufferWidth, drawingBufferHeight);
  }
  const nearest = Cartesian3.fromRadians(
    Math.min(Math.max(eye.longitude, west), east),
    Math.min(Math.max(eye.latitude, south), north),
  );
  const distance = Cartesian3.distance(Cartographic.toCartesian(eye), nearest);
  return (2 * distance * Math.tan((frustum.fovy ?? 1) / 2)) / canvas.clientHeight;
}

/**
 * The tile of the ground at a place, as CesiumJS chooses it: the first one whose errors are not seen.
 * There is none at the poles when the heights are in web mercator.
 */
function groundAt(
  scene: Scene,
  { terrainProvider, maximumScreenSpaceError }: Globe,
  place: Cartographic,
): { readonly area: Rectangle; readonly error: number } | undefined {
  if (!Rectangle.contains(terrainProvider.tilingScheme.rectangle, place)) {
    return undefined;
  }
  for (let level = 0; ; level += 1) {
    const { x, y } = terrainProvider.tilingScheme.positionToTileXY(place, level);
    const area = terrainProvider.tilingScheme.tileXYToRectangle(x, y, level);
    const error = terrainProvider.getLevelMaximumGeometricError(level);
    if (level === MAX_LEVEL || error / metersPerPixel(scene, area) <= maximumScreenSpaceError) {
      return { area, error };
    }
  }
}

/** The level whose pixels are about as large as the errors of the ground, as CesiumJS chooses it. */
function levelFor(
  { tilingScheme, tileWidth, rectangle, maximumLevel = MAX_LEVEL }: ServerImageryProvider,
  { area, error }: { readonly area: Rectangle; readonly error: number },
): number {
  const { south = 0, north = 0 } = Rectangle.intersection(area, rectangle) ?? {};
  const latitude = Math.max(south, Math.min(north, 0));
  const scale = tilingScheme instanceof GeographicTilingScheme ? 1 : Math.cos(latitude);
  const world = tilingScheme.ellipsoid.maximumRadius * tilingScheme.rectangle.width * scale;
  const pixel = world / (tileWidth * tilingScheme.getNumberOfXTilesAtLevel(0));
  return Math.min(Math.max(0, Math.round(Math.log2(pixel / error))), maximumLevel);
}

/**
 * Finds the tile that the globe shows at a place. CesiumJS does not say which one it is, so this
 * follows how it chooses.
 *
 * @returns The tile, or `undefined` when the images do not go there or there is no ground.
 */
export function shownTile(
  { scene }: CesiumWidget,
  provider: ServerImageryProvider,
  latlng: LatLngAlt,
): PlaceInTile | undefined {
  const globe: Globe | undefined = scene.globe;
  const lng = wrapped(latlng.lng);
  const place = Cartographic.fromDegrees(lng, latlng.lat);
  if (
    !globe ||
    scene.mode === SceneMode.MORPHING ||
    !Rectangle.contains(provider.rectangle, place)
  ) {
    return undefined;
  }
  const ground = groundAt(scene, globe, place);
  if (!ground) {
    return undefined;
  }
  const level = levelFor(provider, ground);
  const { x, y } = provider.tilingScheme.positionToTileXY(place, level);
  const tile = { x, y, level };
  const [west, south, east, north] = boxOf(provider.crs, tile);
  const { crs, tileWidth } = provider;
  const point = pointIn(crs, { lat: latlng.lat, lng });
  return {
    tile,
    at: [(point[0] - west) / (east - west), (north - point[1]) / (north - south)],
    place: { crs, point, resolution: (east - west) / tileWidth },
  };
}

/** A longitude from -180 to 180. */
const wrapped = (lng: number): number =>
  lng >= -180 && lng <= 180 ? lng : ((((lng + 180) % 360) + 360) % 360) - 180;
