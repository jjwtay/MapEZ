/** Colors for areas that have none: neighbors in the data are far apart on the color wheel. */
const COUNT = 360;
const GOLDEN_ANGLE = 137.508;

const palette = (saturation: number, lightness: number, alpha: number): readonly string[] =>
  Array.from(
    { length: COUNT },
    (_, i) =>
      `hsl(${Math.round((i * GOLDEN_ANGLE) % 360)} ${saturation}% ${lightness}% / ${alpha})`,
  );

const FILLS = palette(70, 55, 0.4);
const STROKES = palette(70, 30, 0.9);

export const fillOf = (area: number): string => FILLS[area % COUNT] ?? "gray";
export const strokeOf = (area: number): string => STROKES[area % COUNT] ?? "black";
