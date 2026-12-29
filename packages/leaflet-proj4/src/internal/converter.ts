import proj4 from "proj4";
import { type Conversion, correctOneSided } from "./one-sided.js";

const NAMES = [
  /^urn:ogc:def:crs:([^:]+):[^:]*:(.+)$/i,
  /^https?:\/\/www\.opengis\.net\/def\/crs\/([^/]+)\/[^/]+\/(.+)$/i,
];

/** The short form of a code, such as `EPSG:3413` for `urn:ogc:def:crs:EPSG::3413`. */
export function shortCode(name: string): string {
  for (const pattern of NAMES) {
    const [, authority, code] = pattern.exec(name) ?? [];
    if (authority !== undefined && code !== undefined) {
      return `${authority}:${code}`;
    }
  }
  return name;
}

/** Converts from WGS 84 to a CRS, and back. */
export function converterFor(code: string, definition: string | undefined): Conversion {
  try {
    return correctOneSided(proj4(definition ?? code));
  } catch (cause) {
    throw new Error(
      definition === undefined
        ? `proj4 does not know "${code}": give its definition, such as the PROJ string on epsg.io`
        : `The definition of "${code}" cannot be read: ${definition}`,
      { cause },
    );
  }
}
