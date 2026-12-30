import { describe, expect, it } from "vitest";
import { Proj4Mapi, Proj4Projection } from "../src/index.js";

const WGS84 = "+datum=WGS84 +units=m";
const RADIANS = Math.PI / 180;
const EARTH = 6378137;
const HEIGHT = 5_500_000;
const arctic = new Proj4Projection(`+proj=gnom +lat_0=90 +lon_0=0 ${WGS84}`);

/** The degrees of the earth between two places. */
function angle(lat: number, lng: number, lat0: number, lng0: number): number {
  const [a, b, turn] = [lat * RADIANS, lat0 * RADIANS, (lng - lng0) * RADIANS];
  const cosine = Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(turn);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) / RADIANS;
}

/** How far around the earth can be seen from a height. */
const reach = (height: number): number => Math.acos(EARTH / (EARTH + height)) / RADIANS;

/** Projections that do not show the whole earth: the definition, the middle and the degrees to the edge. */
const VIEWS = [
  [`+proj=gnom +lat_0=90 +lon_0=0 ${WGS84}`, 90, 0, 90],
  [`+proj=gnom +lat_0=-90 +lon_0=0 ${WGS84}`, -90, 0, 90],
  [`+proj=gnom ${WGS84}`, 0, 0, 90],
  [`+proj=gnom +lat_0=45 +lon_0=170 ${WGS84}`, 45, 170, 90],
  [`+proj=gnom +lat_0=45 +lon_0=20 +pm=ferro ${WGS84}`, 45, 20 - 17 - 40 / 60, 90],
  [`+proj=ortho +lat_0=40 +lon_0=10 ${WGS84}`, 40, 10, 90],
  [`+proj=tpers +h=${HEIGHT} ${WGS84}`, 0, 0, reach(HEIGHT)],
  [`+proj=tpers +h=${HEIGHT} +lat_0=40 +lon_0=170 ${WGS84}`, 40, 170, reach(HEIGHT)],
  [`+proj=tpers +h=${HEIGHT} +lat_0=-90 ${WGS84}`, -90, 0, reach(HEIGHT)],
  [`+proj=tpers +h=${HEIGHT} +lat_0=40 +tilt=30 +azi=20 ${WGS84}`, 40, 0, reach(HEIGHT)],
  [`+proj=Tilted_Perspective +h=35785831 ${WGS84}`, 0, 0, reach(35785831)],
] as const;

describe("What is behind the horizon", () => {
  it.each(VIEWS)("has no point in %s", (definition, lat0, lng0, edge) => {
    const projection = new Proj4Projection(definition);
    const wrong: unknown[] = [];
    let [seen, hidden] = [0, 0];
    for (let lat = -90; lat <= 90; lat += 5) {
      for (let lng = -180; lng <= 180; lng += 5) {
        const degrees = angle(lat, lng, lat0, lng0);
        // What is just at the edge can be on either side.
        if (Math.abs(degrees - edge) < 0.1) {
          continue;
        }
        const isSeen = degrees < edge;
        const { x, y } = projection.project({ lat, lng });
        if (isSeen !== (Number.isFinite(x) && Number.isFinite(y))) {
          wrong.push({ lat, lng, x, y });
        }
        if (isSeen) seen += 1;
        else hidden += 1;
      }
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(300);
    expect(hidden).toBeGreaterThan(300);
  });

  it.each(VIEWS)("is all that is lost in %s", (definition, lat0) => {
    const projection = new Proj4Projection(definition);
    const lost: unknown[] = [];
    let seen = 0;
    // With the middle of the map, where the formulas divide by zero.
    for (const lat of [lat0, ...Array.from({ length: 25 }, (_, i) => i * 7.5 - 90)]) {
      for (let lng = -180; lng <= 180; lng += 2.5) {
        const point = projection.project({ lat, lng });
        if (Math.hypot(point.x, point.y) < 1e9) {
          seen += 1;
          const found = projection.unproject(point);
          if (!found || angle(found.lat, found.lng, lat, lng) > 1e-4) {
            lost.push({ lat, lng, found });
          }
        }
      }
    }
    expect(lost).toEqual([]);
    expect(seen).toBeGreaterThan(300);
  });

  it("is the other half of the earth in a gnomonic projection", () => {
    expect(arctic.project({ lat: 1, lng: 0 }).y / 1000).toBeCloseTo(-365403, 0);
    for (const lat of [0, -1, -60, -89, -90]) {
      expect(arctic.project({ lat, lng: 0 })).toEqual({ x: Number.NaN, y: Number.NaN });
    }
  });

  it("does not depend on the turn of the longitude", () => {
    const view = new Proj4Projection(`+proj=tpers +h=${HEIGHT} +lon_0=170 ${WGS84}`);
    expect(view.project({ lat: 0, lng: 190 }).x).toBeCloseTo(
      view.project({ lat: 0, lng: -170 }).x,
      3,
    );
    expect(view.project({ lat: 0, lng: 350 }).x).toBeNaN();
    expect(view.project({ lat: 0, lng: -10 }).x).toBeNaN();
  });

  it("makes no shape", () => {
    // Around the south pole, on a map of the north.
    expect(arctic.projectShape([0, -86, 5, -86, 5, -84, 0, -84, 0, -86])).toBeUndefined();
    expect(arctic.projectShape([0, -60, 5, -60, 5, -58, 0, -58, 0, -60])).toBeUndefined();
    expect(arctic.projectShape([0, 20, 5, 20, 5, -20, 0, -20, 0, 20])).toBeUndefined();
    expect(arctic.projectShape([0, 60, 5, 60, 5, 58, 0, 58, 0, 60])).toBeDefined();
    const satellite = new Proj4Projection(`+proj=tpers +h=${HEIGHT} ${WGS84}`);
    expect(satellite.projectShape([175, 0, 180, 0, 180, 5, 175, 5, 175, 0])).toBeUndefined();
    expect(satellite.projectShape([5, 0, 10, 0, 10, 5, 5, 5, 5, 0])).toBeDefined();
  });

  it("has no pixel on a viewport", () => {
    const mapi = new Proj4Mapi({
      projectedBounds: [-4e6, -4e6, 4e6, 4e6],
      width: 256,
      height: 256,
      projection: `+proj=tpers +h=${HEIGHT} ${WGS84}`,
    });
    expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 0 })).toEqual({ x: 128, y: 128 });
    expect(mapi.latLngAltToContainerPoint({ lat: 0, lng: 180 })).toEqual({
      x: Number.NaN,
      y: Number.NaN,
    });
  });
});

describe("The middle of a map that shows one side of the earth", () => {
  it.each([
    ["gnom", 0, 0],
    ["gnom +x_0=5000 +y_0=-7000", 5000, -7000],
    [`tpers +h=${HEIGHT}`, 0, 0],
    [`tpers +h=${HEIGHT} +tilt=30 +azi=20`, 0, 0],
  ])("is the place of lat_0 and lon_0 in %s", (name, x, y) => {
    for (const lat0 of [-90, 0, 40, 90]) {
      const projection = new Proj4Projection(`+proj=${name} +lat_0=${lat0} +lon_0=10 ${WGS84}`);
      for (const beside of [0, 1e-4, 1e-2]) {
        const found = projection.unproject({ x: x + beside, y });
        expect(found && angle(found.lat, found.lng, lat0, 10)).toBeLessThan(1e-5);
        const [lng = 0, lat = 0] = projection.unprojectPositions([x + beside, y], undefined, {
          check: false,
        });
        expect(angle(lat, lng, lat0, 10)).toBeLessThan(1e-5);
      }
    }
  });

  it("is found in Van der Grinten too, which shows all of the earth", () => {
    const projection = new Proj4Projection(`+proj=vandg +lon_0=10 +x_0=500 +y_0=70 ${WGS84}`);
    for (const beside of [0, 1e-4, 1e-2]) {
      const found = projection.unproject({ x: 500 + beside, y: 70 });
      expect(found && angle(found.lat, found.lng, 0, 10)).toBeLessThan(1e-5);
    }
    const { x, y } = projection.project({ lat: 10, lng: -160 });
    const place = projection.unproject({ x, y });
    expect(place && angle(place.lat, place.lng, 10, -160)).toBeLessThan(1e-5);
  });

  it("is right in feet", () => {
    const feet = new Proj4Projection("+proj=gnom +lat_0=40 +x_0=304.8 +datum=WGS84 +units=ft");
    const found = feet.unproject({ x: 1000, y: 0 });
    expect(found && angle(found.lat, found.lng, 40, 0)).toBeLessThan(1e-5);
  });
});

describe("What is behind the camera of a tilted view", () => {
  // The horizon is 10 degrees away, and to the south it is behind the camera.
  const low = new Proj4Projection(`+proj=tpers +h=100000 +tilt=30 ${WGS84}`);

  it("has no point, although it is before the horizon", () => {
    for (const lat of [-1, 0, 2, 5, 10]) {
      const point = low.project({ lat, lng: 0 });
      const found = low.unproject(point);
      expect(found && angle(found.lat, found.lng, lat, 0)).toBeLessThan(1e-5);
    }
    for (const lat of [-2, -5, -10]) {
      expect(low.project({ lat, lng: 0 })).toEqual({ x: Number.NaN, y: Number.NaN });
    }
  });

  it("is not found in the sky", () => {
    expect(low.unproject({ x: 0, y: 326_373 })).toBeUndefined();
    expect(low.unproject({ x: 0, y: 1_043_596 })).toBeUndefined();
  });
});
