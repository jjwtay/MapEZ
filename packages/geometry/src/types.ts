/**
 * Lines, or the rings of an area, in degrees. The positions of all of them are
 * in one list, which is fast for large shapes.
 */
export interface Rings {
  /** Longitude, latitude, longitude, latitude and so on. */
  readonly lngLats: ArrayLike<number>;
  /** The number of positions up to the end of each ring. */
  readonly ringEnds: ArrayLike<number>;
}

/** {@link Rings} that this package has written. */
export interface RingArrays extends Rings {
  readonly lngLats: Float64Array;
  readonly ringEnds: Uint32Array;
}

/** The rings of an area, with marks where an edge is no border of it. */
export interface MarkedRings extends RingArrays {
  /**
   * A number for each position: `1` if the edge from there to the next one is
   * only there because the map ends, or because it is along a pole. The outline
   * of the area leaves it out. Otherwise `0`.
   */
  readonly cuts: Uint8Array;
}

/** A meridian where a map ends, such as that of 180 degrees. */
export interface MeridianEdge {
  /** That it is a meridian, since a map can end at other lines too. */
  readonly type: "meridian";
  /** In degrees. */
  readonly longitude: number;
}

/**
 * A circle on the earth where a map ends, such as the horizon of one that shows
 * the earth from space. The map is what is inside of it.
 */
export interface CircleEdge {
  /** That it is a circle. */
  readonly type: "circle";
  /** The place in its middle. */
  readonly center: {
    /** Its longitude. */
    readonly lng: number;
    /** Its latitude, from -90 to 90. */
    readonly lat: number;
  };
  /**
   * How far it is from there, in degrees along the earth: more than 0, and less
   * than 180. With 90, it is around half of the earth.
   */
  readonly radius: number;
}

/** Where a map ends, and shapes are cut. */
export type MapEdge = MeridianEdge | CircleEdge;

/** A map that repeats the world to the left and right. */
export interface RepeatingMap {
  /**
   * The longitude where one copy of the world ends and the next one begins.
   *
   * @defaultValue `180`
   */
  readonly edge?: number;
  /**
   * The latitude at a part of the straight line on the map between two others,
   * such as `0.5` for its middle.
   *
   * @defaultValue That of a map in degrees
   */
  readonly latitudeBetween?: (from: number, to: number, part: number) => number;
}
