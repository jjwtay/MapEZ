import { type Billboard, Color, PinBuilder } from "cesium";

/** What a billboard can show: the address of an image, or the image. */
export type MarkerImage = string | HTMLImageElement | HTMLCanvasElement;

/** How wide and high a pin is, in pixels. */
export const PIN_SIZE = 48;

/** It keeps the pins that it has made. */
let builder: PinBuilder | undefined;

/** A pin in a color of CSS, as sharp as the screen. */
export function pinOf(color: string | undefined): HTMLCanvasElement {
  builder ??= new PinBuilder();
  const parsed = color === undefined ? undefined : Color.fromCssColorString(color);
  return builder.fromColor(parsed ?? Color.ROYALBLUE, Math.round(PIN_SIZE * devicePixelRatio));
}

/** The names of images that have no address, so that billboards with the same one share it. */
const names = new WeakMap<object, string>();
let count = 0;

function nameOf(image: MarkerImage): string {
  if (typeof image === "string") {
    return image;
  }
  const name = names.get(image) ?? `mapez-image-${(count += 1)}`;
  names.set(image, name);
  return name;
}

/** Gives a billboard an image, if it has another one. */
export function showImage(billboard: Billboard, image: MarkerImage): void {
  const name = nameOf(image);
  if (billboard.image !== name) {
    billboard.setImage(name, image);
  }
}
