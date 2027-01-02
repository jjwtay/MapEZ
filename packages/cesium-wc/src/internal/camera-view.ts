import { type Camera, Cartesian3, Math as CesiumMath } from "cesium";

/** Where a camera is and where it looks. Angles are in degrees, and the height is in meters. */
export interface CameraView {
  readonly position: readonly [lat: number, lng: number];
  readonly height: number;
  readonly heading: number;
  readonly pitch: number;
  readonly roll: number;
}

/** Looks straight down, with the north on top. */
export const DOWN = { heading: 0, pitch: -90, roll: 0 } as const;

/** Rounds away what calculating with radians leaves, which is far less than a millimeter. */
const round = (value: number, digits: number): number => {
  const factor = 10 ** digits;
  // Adding 0 makes -0 to 0.
  return Math.round(value * factor) / factor + 0;
};

const degrees = (angle: number): number => round(CesiumMath.toDegrees(angle), 9);

/** CesiumJS knows directions less exactly than places, above all straight down. */
const direction = (angle: number): number => round(CesiumMath.toDegrees(angle), 6);

/** Says where a camera is now. */
export function viewOf(camera: Camera): CameraView {
  const { latitude, longitude, height } = camera.positionCartographic;
  const roll = direction(camera.roll);
  return {
    position: [degrees(latitude), degrees(longitude)],
    height: round(height, 3),
    // CesiumJS says 360 for the north.
    heading: direction(camera.heading) % 360,
    pitch: direction(camera.pitch),
    roll: roll > 180 ? round(roll - 360, 6) : roll,
  };
}

/** Moves a camera at once. What is not given stays as it is. */
export function look(camera: Camera, changes: Partial<CameraView>): void {
  const { position, height, heading, pitch, roll } = { ...viewOf(camera), ...changes };
  const [lat, lng] = position;
  // A flight would go on with the next frame.
  camera.cancelFlight();
  camera.setView({
    destination: Cartesian3.fromDegrees(lng, lat, height),
    orientation: {
      heading: CesiumMath.toRadians(heading),
      pitch: CesiumMath.toRadians(pitch),
      roll: CesiumMath.toRadians(roll),
    },
  });
}
