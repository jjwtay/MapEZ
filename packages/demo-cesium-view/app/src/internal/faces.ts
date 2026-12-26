/** The polygons of a KML document as flat faces in 3D. */
import {
  featuresOf,
  type KmlDocument,
  parseColor,
  parseCoordinates,
  type RgbaColor,
  styleResolver,
} from "@kml-ts/parser";

/** A place, with its height in meters above the ellipsoid. */
export type Place = readonly [lng: number, lat: number, altitude: number];

/** One flat face, with its holes. The rings are not closed. */
export interface Face {
  /** The outline, and then the holes. */
  readonly rings: readonly (readonly Place[])[];
  readonly fill?: RgbaColor;
  readonly stroke?: RgbaColor;
  readonly lineWidth: number;
}

type Style = Omit<Face, "rings">;

type Geometry = NonNullable<
  Extract<
    ReturnType<typeof placemarksOf>[number],
    { readonly kind: "Placemark" }
  >["AbstractGeometryGroup"]
>;
type Polygon = Extract<Geometry, { readonly kind: "Polygon" }>;

function placemarksOf(document: KmlDocument) {
  return [...featuresOf(document)].flatMap(({ feature }) =>
    feature.kind === "Placemark" ? [feature] : [],
  );
}

function polygonsOf(geometry: Geometry | undefined): readonly Polygon[] {
  if (geometry?.kind === "MultiGeometry") {
    return (geometry.AbstractGeometryGroup ?? []).flatMap((inner) => polygonsOf(inner));
  }
  return geometry?.kind === "Polygon" ? [geometry] : [];
}

/** A ring without its last point, which is the first again. */
function ringOf(coordinates: readonly string[] | undefined, isOnGround: boolean): readonly Place[] {
  const places = parseCoordinates(coordinates ?? []).map(([lng, lat, altitude = 0]): Place => [
    lng,
    lat,
    isOnGround ? 0 : altitude,
  ]);
  const [first, last] = [places[0], places.at(-1)];
  const isClosed = places.length > 1 && first?.every((value, index) => value === last?.[index]);
  return isClosed ? places.slice(0, -1) : places;
}

/** The walls from a ring down to the ground. */
function wallsOf(ring: readonly Place[]): readonly (readonly Place[])[] {
  return ring.map((from, index) => {
    const to = ring[(index + 1) % ring.length] ?? from;
    return [from, to, [to[0], to[1], 0], [from[0], from[1], 0]];
  });
}

/** What the heights of a polygon mean. KML 2.2 and 2.3 have it under different names. */
function modeOf(polygon: Polygon): string {
  const mode =
    "altitudeModeGroup" in polygon
      ? polygon.altitudeModeGroup
      : "altitudeMode" in polygon
        ? polygon.altitudeMode
        : undefined;
  return typeof mode === "object" ? mode.value : (mode ?? "clampToGround");
}

function facesOfPolygon(polygon: Polygon, style: Style): readonly Face[] {
  const mode = modeOf(polygon);
  const isOnGround = mode === "clampToGround" || mode === "clampToSeaFloor";
  const rings = [polygon.outerBoundaryIs, ...(polygon.innerBoundaryIs ?? [])]
    .map((boundary) => ringOf(boundary?.LinearRing?.coordinates, isOnGround))
    .filter((ring) => ring.length > 2);
  if (rings.length === 0) {
    return [];
  }
  const walls = polygon.extrude === true && !isOnGround ? rings.flatMap(wallsOf) : [];
  const all = [rings, ...walls.map((wall) => [wall])];
  return all.map((one) => Object.assign({ rings: one }, style));
}

/**
 * All polygons of a document, whatever their `visibility`. The ground is the ellipsoid, since
 * the demo has no terrain, and heights above the sea are taken as heights above it.
 */
export function facesOf(document: KmlDocument): readonly Face[] {
  const styleOf = styleResolver(document);
  return placemarksOf(document).flatMap((placemark) => {
    const { PolyStyle, LineStyle } = styleOf(placemark).style;
    const style: Style = {
      ...(PolyStyle?.fill !== false && { fill: parseColor(PolyStyle?.color ?? "ffffffff") }),
      ...(PolyStyle?.outline !== false && { stroke: parseColor(LineStyle?.color ?? "ffffffff") }),
      lineWidth: LineStyle?.width ?? 1,
    };
    return polygonsOf(placemark.AbstractGeometryGroup).flatMap((one) => facesOfPolygon(one, style));
  });
}
