import {
  Cartesian2,
  type Cartesian3,
  Cartographic,
  type CesiumWidget,
  Math as CesiumMath,
  SceneMode,
} from "cesium";
import type { InteractionPosition, Picked } from "./types.js";

/** Finding a place on rough ground takes time, and several ask for that of the same event. */
const positions = new WeakMap<MouseEvent, InteractionPosition>();

/** Says where an event is on a globe. */
export function positionIn(widget: CesiumWidget, event: MouseEvent): InteractionPosition {
  const known = positions.get(event);
  if (known) {
    return known;
  }
  const { left, top } = widget.canvas.getBoundingClientRect();
  const containerPoint = new Cartesian2(event.clientX - left, event.clientY - top);
  const cartesian = groundAt(widget, containerPoint);
  const ground = cartesian && Cartographic.fromCartesian(cartesian);
  let picked: { readonly value: Picked | undefined } | undefined;
  const position: InteractionPosition = {
    widget,
    latlng: ground && {
      lat: CesiumMath.toDegrees(ground.latitude),
      lng: CesiumMath.toDegrees(ground.longitude),
      alt: ground.height,
    },
    cartesian,
    containerPoint,
    originalEvent: event,
    pick: () => {
      picked ??= { value: widget.scene.pick(containerPoint) };
      return picked.value;
    },
  };
  positions.set(event, position);
  return position;
}

/** The place on the ground at a pixel, or on the ellipsoid where the ground is not loaded yet. */
function groundAt(widget: CesiumWidget, pixel: Cartesian2): Cartesian3 | undefined {
  // Somebody can ask for the place of an event later, when there is no globe any more.
  if (widget.isDestroyed() || widget.scene.mode === SceneMode.MORPHING) {
    return undefined;
  }
  const { scene } = widget;
  const { camera } = scene;
  // There is no globe if the app has made one without.
  const globe: typeof scene.globe | undefined = scene.globe;
  const ray = camera.getPickRay(pixel);
  return (ray && globe?.pick(ray, scene)) ?? camera.pickEllipsoid(pixel);
}
