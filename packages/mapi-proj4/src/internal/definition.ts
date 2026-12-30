/** A number that proj4 sets for a projection but does not type. */
export function numberOf(projection: object, key: string): number | undefined {
  const value: unknown = Reflect.get(projection, key);
  return typeof value === "number" ? value : undefined;
}

/** The projection's central meridian in degrees from Greenwich. */
export function centralMeridian(projection: object): number {
  const fromPrime = numberOf(projection, "long0") ?? 0;
  const prime = numberOf(projection, "from_greenwich") ?? 0;
  return ((fromPrime + prime) * 180) / Math.PI;
}

/** How many meters a degree has at the equator, as OGC defines it for all systems in degrees. */
const METERS_PER_DEGREE = (6378137 * Math.PI) / 180;

/** How many meters a unit of the projection has. */
export function metersPerUnit(projection: object): number {
  if (Reflect.get(projection, "projName") === "longlat") {
    // For WKT, proj4 also has a `to_meter` here. It is that of the unit and the ellipsoid of the
    // file, but the numbers are in degrees all the same.
    return METERS_PER_DEGREE;
  }
  // A rotated pole (`+proj=ob_tran +o_proj=longlat`) is in degrees too.
  const unit = Reflect.get(projection, "isIdentity") === true ? METERS_PER_DEGREE : 1;
  return unit * (numberOf(projection, "to_meter") ?? 1);
}
