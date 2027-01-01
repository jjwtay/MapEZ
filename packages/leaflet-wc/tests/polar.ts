import { Bounds, LatLng, Point, ProjectedCRS, Transformation } from "leaflet";

const EARTH_RADIUS = 6378137;
const RADIANS = Math.PI / 180;

/** A map around a pole, of the stereographic projection of a sphere. */
export function polar(
  latitude: 90 | -90,
  resolutions: readonly number[] = [32768, 16384],
): typeof ProjectedCRS {
  const side = Math.sign(latitude);
  return class extends ProjectedCRS {
    static override code = `TEST:${latitude}`;
    static override projection = {
      bounds: new Bounds([-4194304, -4194304], [4194304, 4194304]),
      project({ lat, lng }: LatLng): Point {
        const distance = 2 * EARTH_RADIUS * Math.tan(((90 - side * lat) * RADIANS) / 2);
        return new Point(
          distance * Math.sin(lng * RADIANS),
          -side * distance * Math.cos(lng * RADIANS),
        );
      },
      unproject({ x, y }: Point): LatLng {
        const angle = 2 * Math.atan(Math.hypot(x, y) / (2 * EARTH_RADIUS));
        return new LatLng(side * (90 - angle / RADIANS), Math.atan2(x, -side * y) / RADIANS);
      },
    };
    static override transformation = new Transformation(1, 4194304, -1, 4194304);
    static override resolutions = [...resolutions];
  };
}
