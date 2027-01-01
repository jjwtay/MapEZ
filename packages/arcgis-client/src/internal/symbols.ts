import { type FeatureStyle, PLAIN_STYLE } from "@mapez/client-core";
import { serviceUrl } from "./requests.js";
import { numberOf, recordOf, type Values } from "./values.js";

/** ArcGIS has its lengths in points of 1/72 inch. */
export const pixelsOf = (points: number): number => (points * 96) / 72;

// Colors -------------------------------------------------------------------

/** Red, green and blue, and how opaque it is, all up to 255. */
type Color = readonly [number, number, number, number];

export function colorOf(value: unknown): Color | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const [red, green, blue, alpha] = value;
  return [numberOf(red, 0), numberOf(green, 0), numberOf(blue, 0), numberOf(alpha, 255)];
}

export const cssOf = ([red, green, blue, alpha]: Color, part = 1): string =>
  `rgba(${[red, green, blue].map(Math.round).join(", ")}, ${Number(((alpha / 255) * part).toFixed(3))})`;

// Symbols ------------------------------------------------------------------

/** The dashes of lines, as multiples of their width. */
const DASHES: Readonly<Record<string, readonly number[]>> = {
  esriSLSDash: [4, 3],
  esriSLSDot: [1, 3],
  esriSLSDashDot: [4, 3, 1, 3],
  esriSLSDashDotDot: [8, 3, 1, 3, 1, 3],
  esriSLSLongDash: [8, 3],
  esriSLSLongDashDot: [8, 3, 1, 3],
  esriSLSShortDash: [4, 1],
  esriSLSShortDashDot: [4, 1, 1, 1],
  esriSLSShortDashDotDot: [4, 1, 1, 1, 1, 1],
  esriSLSShortDot: [1, 1],
};

function lineOf({ style, color: given, width: points }: Values): FeatureStyle {
  const color = colorOf(given);
  const width = pixelsOf(numberOf(points, 0));
  if (!color || width <= 0 || style === "esriSLSNull") {
    return {};
  }
  const dash = DASHES[String(style)]?.map((length) => length * width);
  return { stroke: cssOf(color), width, ...(dash && { dash }) };
}

function areaOf({ style, color: given, outline }: Values): FeatureStyle {
  const color = style === "esriSFSNull" ? undefined : colorOf(given);
  // All others are patterns of lines, which cover only a part.
  const part = style === "esriSFSSolid" ? 1 : 0.3;
  return { fill: color ? cssOf(color, part) : "transparent", ...lineOf(recordOf(outline)) };
}

const POINT_SHAPES: Readonly<Record<string, FeatureStyle["shape"]>> = {
  esriSMSCircle: "circle",
  esriSMSSquare: "square",
  esriSMSDiamond: "diamond",
  esriSMSTriangle: "triangle",
  esriSMSCross: "cross",
  esriSMSX: "x",
};

/** ArcGIS turns symbols to the left, and moves them up. */
function placeOf({ angle, xoffset, yoffset }: Values): FeatureStyle {
  const x = pixelsOf(numberOf(xoffset, 0));
  const y = pixelsOf(numberOf(yoffset, 0));
  return {
    ...(typeof angle === "number" && angle !== 0 && { angle: -angle }),
    ...((x !== 0 || y !== 0) && { offset: [x, -y] }),
  };
}

function pointOf(symbol: Values): FeatureStyle {
  const color = colorOf(symbol["color"]);
  return {
    shape: POINT_SHAPES[String(symbol["style"])] ?? "circle",
    fill: color ? cssOf(color) : "transparent",
    size: pixelsOf(numberOf(symbol["size"], 8)),
    ...lineOf(recordOf(symbol["outline"])),
    ...placeOf(symbol),
  };
}

function pictureOf(symbol: Values, layer: string): FeatureStyle {
  const { url = "", imageData, contentType = "image/png", width, height } = symbol;
  const address = String(url);
  const picture = imageData
    ? `data:${String(contentType)};base64,${String(imageData)}`
    : /^(https?:|data:)/.test(address)
      ? address
      : serviceUrl(layer, `/images/${address}`, {});
  return {
    ...PLAIN_STYLE,
    picture,
    size: [pixelsOf(numberOf(width, 12)), pixelsOf(numberOf(height, 12))],
    ...placeOf(symbol),
  };
}

/** The style for a symbol, which is a plain one if it is of a kind that is not known. */
export function styleOfSymbol(value: unknown, layer: string): FeatureStyle {
  const symbol = recordOf(value);
  switch (symbol["type"]) {
    case "esriSMS":
      return pointOf(symbol);
    case "esriPMS":
      return pictureOf(symbol, layer);
    case "esriSLS":
      return lineOf(symbol);
    case "esriSFS":
      return areaOf(symbol);
    default:
      return PLAIN_STYLE;
  }
}
