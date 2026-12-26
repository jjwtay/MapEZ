/** The same moves for tiles and for the whole screen, to compare how long each takes. */
import type { LeafletMap } from "leaflet";

export interface Step {
  readonly name: string;
  readonly move: (map: LeafletMap) => void;
}

const NO_ANIMATION = { animate: false } as const;

/** Moves a whole screen, so that nothing of what is shown can stay. */
const pan =
  (screens: number) =>
  (map: LeafletMap): void =>
    void map.panBy([screens * map.getSize().x, 0], NO_ANIMATION);
const zoom =
  (by: number) =>
  (map: LeafletMap): void =>
    void map.setZoom(map.getZoom() + by, NO_ANIMATION);

/** The first four show new areas, and the others only what was shown before. */
export const STEPS: readonly Step[] = [
  { name: "A screen to the east", move: pan(1) },
  { name: "Another", move: pan(1) },
  { name: "Another", move: pan(1) },
  { name: "Zoom in", move: zoom(1) },
  { name: "Zoom back out", move: zoom(-1) },
  { name: "Back, a screen to the west", move: pan(-1) },
  { name: "Another", move: pan(-1) },
  { name: "Another", move: pan(-1) },
];

/**
 * Does the steps one after another.
 *
 * @param settled - Resolves when the map is complete.
 * @returns How long each step took until the map was complete, in milliseconds.
 */
export async function runSteps(
  map: LeafletMap,
  settled: () => Promise<void>,
  steps: readonly Step[] = STEPS,
): Promise<readonly number[]> {
  const [step, ...rest] = steps;
  if (!step) {
    return [];
  }
  const start = performance.now();
  step.move(map);
  await settled();
  const took = performance.now() - start;
  return [took, ...(await runSteps(map, settled, rest))];
}
