/** Shared public types of @mapez/demo-polygons-plugin. */

/** A ring of positions. Across the 180° line, both 170 to -170 and 170 to 190 work. */
export type Ring = readonly (readonly [lng: number, lat: number])[];

/** An area with a name, of one or more polygons. */
export interface Area {
  readonly name: string;
  /** Colors of CSS. Without them, each area has a color of its own. */
  readonly fill?: string;
  readonly stroke?: string;
  /** Each polygon is its outline, and then its holes. */
  readonly polygons: readonly (readonly Ring[])[];
}

/** What the plugin has and did, since it was added. */
export interface PolygonStats {
  readonly areas: number;
  readonly polygons: number;
  readonly points: number;
  /** How many images were asked of the plugin and finished. The cache answers the others. */
  readonly images: number;
  /** How many polygons were drawn on all of them, and how many were not in the image. */
  readonly drawn: number;
  readonly skipped: number;
  /** The CRSs whose projected points are kept, the last used at the end. */
  readonly kept: readonly string[];
  /** How often all points were projected, and how long the last time took. */
  readonly projected: number;
  readonly projectedMs: number;
}

/** What the plugin and the main thread say to each other. */
export interface PolygonsContract {
  readonly options: {
    /** The `Name` of the layer. */
    readonly name: string;
    /** The URL of a file that `npm run data` made, or the areas themselves. */
    readonly source: string | readonly Area[];
    /** The definition of each CRS that maps can have, as a PROJ string or a code of proj4. */
    readonly projections: Readonly<Record<string, string>>;
  };
  /** Everything has to be drawn again, as after a change of all of the data. */
  readonly messages: { readonly type: "polygons:redraw" };
  readonly requests: {
    readonly "polygons:stats": { readonly message: object; readonly answer: PolygonStats };
  };
  readonly events: never;
  /** The topmost area at the pixel. */
  readonly info: { readonly "application/json": { readonly name: string } };
}
