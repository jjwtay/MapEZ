import { type FeatureStyle, type LayerFeature, PLAIN_STYLE } from "@mapez/client-core";
import type { ArcGISFeatureLayer } from "../types.js";
import { colorOf, cssOf, pixelsOf, styleOfSymbol } from "./symbols.js";
import { numberOf, recordOf, recordsOf, type Values } from "./values.js";

type Properties = LayerFeature["properties"];

/** Gives the style of a feature by its properties, or `undefined` for one that is not drawn. */
type StyleOf = (properties: Properties) => FeatureStyle | undefined;

// The numbers that something depends on ------------------------------------

/** A number of a feature, which is `NaN` for one that has none. */
const valueOf = (properties: Properties, field: unknown): number =>
  numberOf(properties[String(field)], Number.NaN);

/** The number that a rule is about, which can be a part of another one. */
function numberFor(rule: Values, properties: Properties): number {
  const value = valueOf(properties, rule["field"]);
  const { normalizationField: field, normalizationTotal: total } = rule;
  switch (rule["normalizationType"] ?? (field && "esriNormalizeByField")) {
    case "esriNormalizeByField":
      return value / valueOf(properties, field);
    case "esriNormalizeByPercentOfTotal":
      return (value / numberOf(total, Number.NaN)) * 100;
    case "esriNormalizeByLog":
      return Math.log10(value);
    default:
      return value;
  }
}

/** What belongs to a value, such as a color. */
interface Stop {
  readonly at: number;
  readonly is: readonly number[];
}

/** What belongs to a value between those of a list, in proportion. */
function between(stops: readonly Stop[], value: number): readonly number[] | undefined {
  if (Number.isNaN(value)) {
    return undefined;
  }
  const index = stops.findIndex(({ at }) => at >= value);
  const above = stops[index] ?? stops.at(-1);
  const below = stops[index - 1];
  if (!above || !below) {
    return above?.is;
  }
  const part = (value - below.at) / (above.at - below.at);
  return below.is.map((from, place) => from + ((above.is[place] ?? from) - from) * part);
}

// What changes with the values of a feature --------------------------------

/** Changes a style by the value of a feature. */
type Change = (style: FeatureStyle, properties: Properties) => FeatureStyle;

const stopsOf = (rule: Values, what: string): readonly Stop[] =>
  recordsOf(rule["stops"]).map((stop) => ({
    at: numberOf(stop["value"], 0),
    is: [stop[what]].flat().map((one) => numberOf(one, 255)),
  }));

/** The sizes of a rule, in points. */
function sizesOf(rule: Values): readonly Stop[] {
  const { minDataValue, maxDataValue, minSize, maxSize } = rule;
  const isBetween = [minDataValue, maxDataValue, minSize, maxSize].every(
    (value) => typeof value === "number",
  );
  return isBetween
    ? [
        { at: numberOf(minDataValue, 0), is: [numberOf(minSize, 0)] },
        { at: numberOf(maxDataValue, 0), is: [numberOf(maxSize, 0)] },
      ]
    : stopsOf(rule, "size");
}

/** Makes the symbol of a point larger, or a line wider. The size of a picture is its height. */
function resized(style: FeatureStyle, points: number): FeatureStyle {
  const length = pixelsOf(points);
  const { size } = style;
  if (size === undefined) {
    return style.fill === undefined ? { ...style, width: length } : style;
  }
  return {
    ...style,
    size: typeof size === "number" ? length : [(size[0] / size[1]) * length, length],
  };
}

const recolored = (style: FeatureStyle, color: string): FeatureStyle =>
  style.fill === undefined ? { ...style, stroke: color } : { ...style, fill: color };

/** ArcGIS has angles from the north to the right, or from the east to the left. */
const turned = (style: FeatureStyle, angle: number, type: unknown): FeatureStyle =>
  Number.isNaN(angle) ? style : { ...style, angle: type === "arithmetic" ? 90 - angle : angle };

const CHANGES: Readonly<Record<string, (rule: Values) => Change>> = {
  sizeInfo(rule) {
    const sizes = sizesOf(rule);
    return (style, properties) => {
      const [size] = between(sizes, numberFor(rule, properties)) ?? [];
      return size === undefined || rule["target"] === "outline" ? style : resized(style, size);
    };
  },
  colorInfo(rule) {
    const colors = stopsOf(rule, "color");
    return (style, properties) => {
      const color = colorOf(between(colors, numberFor(rule, properties)));
      return color ? recolored(style, cssOf(color)) : style;
    };
  },
  transparencyInfo(rule) {
    const stops = stopsOf(rule, "transparency");
    return (style, properties) => {
      const [percent] = between(stops, numberFor(rule, properties)) ?? [];
      return percent === undefined ? style : { ...style, opacity: 1 - percent / 100 };
    };
  },
  rotationInfo: (rule) => (style, properties) =>
    turned(style, valueOf(properties, rule["field"]), rule["rotationType"]),
};

/** The old way to turn symbols, such as `[wind]`. */
const turnedBy = ({ rotationExpression }: Values): string | undefined =>
  /^\[(.+)\]$/.exec(String(rotationExpression))?.[1];

function changesOf(renderer: Values): readonly Change[] {
  const turning = turnedBy(renderer);
  const { rotationType } = renderer;
  return [
    ...(turning === undefined
      ? []
      : [{ type: "rotationInfo", field: turning, rotationType } satisfies Values]),
    ...recordsOf(renderer["visualVariables"]),
  ].flatMap((rule) => CHANGES[String(rule["type"])]?.(rule) ?? []);
}

// Which symbol a feature has -----------------------------------------------

/** One symbol for each value of up to three fields. */
function byValue(renderer: Values, toStyle: (symbol: unknown) => FeatureStyle): StyleOf {
  const { field1, field2, field3, fieldDelimiter = ",", defaultSymbol } = renderer;
  const fields = [field1, field2, field3].filter((field) => field).map(String);
  const styles = new Map(
    recordsOf(renderer["uniqueValueInfos"]).map(({ value, symbol }) => [
      String(value),
      toStyle(symbol),
    ]),
  );
  const otherwise = defaultSymbol ? toStyle(defaultSymbol) : undefined;
  return (properties) =>
    styles.get(
      fields.map((field) => String(properties[field] ?? "<Null>")).join(String(fieldDelimiter)),
    ) ?? otherwise;
}

/** One symbol for each range of a number. */
function byRange(renderer: Values, toStyle: (symbol: unknown) => FeatureStyle): StyleOf {
  const { defaultSymbol } = renderer;
  const least = numberOf(renderer["minValue"], -Infinity);
  const ranges = recordsOf(renderer["classBreakInfos"]).map((range) => ({
    min: numberOf(range["classMinValue"], least),
    max: numberOf(range["classMaxValue"], Infinity),
    style: toStyle(range["symbol"]),
  }));
  const otherwise = defaultSymbol ? toStyle(defaultSymbol) : undefined;
  return (properties) => {
    const value = numberFor(renderer, properties);
    return ranges.find(({ min, max }) => value >= min && value <= max)?.style ?? otherwise;
  };
}

function symbolsOf(renderer: Values, toStyle: (symbol: unknown) => FeatureStyle): StyleOf {
  const { type, valueExpression } = renderer;
  // Programs in the language Arcade cannot be run here.
  const kind = valueExpression ? undefined : type;
  if (kind === "uniqueValue") {
    return byValue(renderer, toStyle);
  }
  if (kind === "classBreaks") {
    return byRange(renderer, toStyle);
  }
  const style = kind === "simple" ? toStyle(renderer["symbol"]) : PLAIN_STYLE;
  return () => style;
}

/** How a service draws the features of a layer, as far as it can be done here. */
export function styleOfLayer({ url, drawingInfo }: ArcGISFeatureLayer): StyleOf {
  const renderer = recordOf(drawingInfo["renderer"]);
  const symbolOf = symbolsOf(renderer, (symbol) => styleOfSymbol(symbol, url));
  const changes = changesOf(renderer);
  const seen = 1 - numberOf(drawingInfo["transparency"], 0) / 100;
  return (properties) => {
    const symbol = symbolOf(properties);
    const style = symbol && changes.reduce((one, change) => change(one, properties), symbol);
    return style && seen < 1 ? { ...style, opacity: (style.opacity ?? 1) * seen } : style;
  };
}

const FIELD_NAMES = ["field", "field1", "field2", "field3", "normalizationField"];

/** The names of the fields that the symbols of a layer depend on. */
export function fieldsToDraw({ drawingInfo }: ArcGISFeatureLayer): readonly string[] {
  const renderer = recordOf(drawingInfo["renderer"]);
  const rules = [renderer, ...recordsOf(renderer["visualVariables"])];
  return rules
    .flatMap((rule) => FIELD_NAMES.map((name) => rule[name]))
    .concat(turnedBy(renderer))
    .filter((field): field is string => typeof field === "string" && field !== "");
}
