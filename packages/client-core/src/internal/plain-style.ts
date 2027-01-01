import type { FeatureStyle } from "../types.js";

/** How features of any kind look when nothing else is known: blue, and seen through. */
export const PLAIN_STYLE: FeatureStyle = {
  fill: "rgba(51, 136, 255, 0.3)",
  stroke: "rgba(51, 136, 255, 1)",
  width: 2,
};
