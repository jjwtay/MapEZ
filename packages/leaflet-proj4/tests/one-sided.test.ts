// @vitest-environment jsdom
import { LatLng, LeafletMap, Point, type ProjectedCRS } from "leaflet";
import proj4 from "proj4";
import { describe, expect, it } from "vitest";
import { createProj4CRS, type ProjectedBounds } from "../src/index.js";

const EARTH = 6378137;
const HEIGHT = 5_500_000;
const SATELLITE = `tpers +h=${HEIGHT}`;
const BOUNDS: ProjectedBounds = [
  [-4e6, -4e6],
  [4e6, 4e6],
];

const definitionOf = (name: string): string => `+proj=${name} +datum=WGS84 +units=m`;

const crsOf = (name: string, bounds = BOUNDS): typeof ProjectedCRS =>
  createProj4CRS("TEST:1", { definition: definitionOf(name), bounds });

/** The distance from the middle of a map to the edge of the earth, as a camera without a tilt sees it. */
const RIM = (EARTH * HEIGHT) / Math.sqrt((EARTH + HEIGHT) ** 2 - EARTH ** 2);

const distanceOf = ({ x, y }: Point): number => Math.hypot(x, y);

/** The cosine of the angle between two places. */
function cosine(a: LatLng, b: LatLng): number {
  const [latA, latB, turn] = [a.lat, b.lat, a.lng - b.lng].map((angle) => (angle * Math.PI) / 180);
  return (
    Math.sin(latA ?? 0) * Math.sin(latB ?? 0) +
    Math.cos(latA ?? 0) * Math.cos(latB ?? 0) * Math.cos(turn ?? 0)
  );
}

function places(): readonly LatLng[] {
  const latitudes = Array.from({ length: 19 }, (_, i) => i * 10 - 90);
  const longitudes = Array.from({ length: 24 }, (_, i) => i * 15 - 180);
  return latitudes.flatMap((lat) => longitudes.map((lng) => new LatLng(lat, lng)));
}

describe("a view of one side of the earth", () => {
  it.each([-90, 0, 40, 90])("puts the far side at the edge, seen from above %s north", (lat0) => {
    const { projection } = crsOf(`${SATELLITE} +lat_0=${lat0} +lon_0=10`);
    const { forward } = proj4(definitionOf(`${SATELLITE} +lat_0=${lat0} +lon_0=10`));
    const middle = new LatLng(lat0, 10);
    const [seen, hidden]: [LatLng[], LatLng[]] = [[], []];
    for (const place of places()) {
      const isSeen = cosine(middle, place) > EARTH / (EARTH + HEIGHT);
      (isSeen ? seen : hidden).push(place);
    }
    expect(seen.length).toBeGreaterThan(50);
    expect(hidden.length).toBeGreaterThan(200);
    const moved = seen.filter((place) => {
      const [x = 0, y = 0] = forward([place.lng, place.lat]);
      return distanceOf(projection.project(place).subtract(new Point(x, y))) > 1e-3;
    });
    expect(moved).toEqual([]);
    const inside = hidden.filter(
      (place) => Math.abs(distanceOf(projection.project(place)) - RIM) > 1000,
    );
    expect(inside).toEqual([]);
  });

  it("does not put the other side of the earth in the middle", () => {
    const { x, y } = crsOf(SATELLITE).projection.project(new LatLng(0, 180));
    expect(x).toBeCloseTo(RIM, -2);
    expect(y).toBeCloseTo(0, 3);
  });

  it.each(["gnom", SATELLITE, `${SATELLITE} +tilt=20 +azi=30`])(
    "has the right place in the middle of %s",
    (name) => {
      for (const lat0 of [-90, 0, 40, 90]) {
        const { projection } = crsOf(`${name} +lat_0=${lat0} +lon_0=10`);
        const middle = projection.unproject(new Point(0, 0));
        expect(cosine(middle, new LatLng(lat0, 10))).toBeCloseTo(1, 12);
        expect(middle.lat).toBeCloseTo(lat0, 5);
      }
    },
  );

  it("has the right place in the middle of Van der Grinten too", () => {
    const { projection } = crsOf("vandg +lon_0=10");
    const middle = projection.unproject(new Point(0, 0));
    expect(middle.lat).toBeCloseTo(0, 5);
    expect(middle.lng).toBeCloseTo(10, 5);
    const place = projection.unproject(projection.project(new LatLng(10, 150)));
    expect(place.lat).toBeCloseTo(10, 5);
    expect(place.lng).toBeCloseTo(150, 5);
  });

  it("can have its middle somewhere else than at 0, 0", () => {
    const { projection } = crsOf("gnom +lat_0=40 +x_0=5000 +y_0=-7000", [
      [-3e6 + 5000, -3e6 - 7000],
      [3e6 + 5000, 3e6 - 7000],
    ]);
    const middle = projection.unproject(new Point(5000, -7000));
    expect(middle.lat).toBeCloseTo(40, 5);
    expect(middle.lng).toBeCloseTo(0, 5);
  });

  it("has the far side of a gnomonic map far outside of it", () => {
    const { projection } = crsOf("gnom +lat_0=90");
    expect(distanceOf(projection.project(new LatLng(60, 0)))).toBeCloseTo(
      EARTH * Math.tan(Math.PI / 6),
      0,
    );
    for (const lat of [0, -30, -89, -90]) {
      const distance = distanceOf(projection.project(new LatLng(lat, 0)));
      expect(distance).toBeGreaterThan(1e10);
      expect(distance).toBeLessThan(1e13);
    }
  });

  it("does not have an area with a part of the far side", () => {
    const definition = definitionOf(SATELLITE);
    const area = { west: 0, south: 0, east: 30, north: 20 };
    expect(() => createProj4CRS("TEST:1", { definition, area })).not.toThrow();
    expect(() => createProj4CRS("TEST:1", { definition, area: { ...area, east: 120 } })).toThrow(
      /no place for/,
    );
  });

  it("has no places behind the camera in the sky of a tilted view", () => {
    // The horizon is 10.08 degrees away, and to the south it is behind the camera.
    const { projection } = crsOf("tpers +h=100000 +tilt=30", [
      [-2e5, -2e5],
      [2e5, 2e5],
    ]);
    for (const y of [326_373, 1_043_596]) {
      expect(projection.unproject(new Point(0, y)).lat).toBeCloseTo(10.08, 1);
    }
    expect(projection.project(new LatLng(-5, 0)).y).toBeLessThan(-1e6);
    expect(projection.project(new LatLng(5, 0)).y).toBeCloseTo(144_175, -1);
  });

  it.each(["gnom +lat_0=90", `${SATELLITE} +lat_0=40`])("can be a map with %s", (name) => {
    const container = document.createElement("div");
    const lat = Number(/lat_0=(\d+)/.exec(name)?.[1]);
    const map = new LeafletMap(container, { crs: crsOf(name), center: [lat, 0], zoom: 1 });
    expect(map.getCenter().lat).toBeCloseTo(lat, 1);
    map.remove();
  });
});
