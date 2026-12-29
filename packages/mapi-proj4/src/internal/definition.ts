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
