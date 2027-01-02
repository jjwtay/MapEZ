import { LayerGroup } from "leaflet";

/** Whether a group has a layer, or a group in it does. */
const contains = (group: LayerGroup, layer: unknown): boolean =>
  group
    .getLayers()
    .some(
      (member) => member === layer || (member instanceof LayerGroup && contains(member, layer)),
    );

/**
 * The layer in a group that a layer belongs to. Leaflet tells of the innermost one, such as one of
 * the markers of a GeoJSON feature with several points, where the group has one layer for all.
 *
 * @param group - The group.
 * @param layer - A layer in the group, or in a group in it.
 * @returns The layer that the group has itself, or the given one if it is not in the group.
 */
export const memberOf = <T>(
  group: LayerGroup,
  layer: T,
): T | ReturnType<LayerGroup["getLayers"]>[number] =>
  group
    .getLayers()
    .find(
      (member) => member === layer || (member instanceof LayerGroup && contains(member, layer)),
    ) ?? layer;
