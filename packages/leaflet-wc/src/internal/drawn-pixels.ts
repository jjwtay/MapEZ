type Picture = HTMLImageElement | HTMLCanvasElement;

const isPicture = (element: Element): element is Picture =>
  element instanceof HTMLImageElement || element instanceof HTMLCanvasElement;

/** Images of other origins that the browser does not let us read. */
const unreadable = new WeakSet<Element>();

/** Where pixels are copied to. It stays in the memory of the processor, where reading is fast. */
let reader: CanvasRenderingContext2D | null | undefined;

/**
 * Says whether an element shows something around an event: in its images and canvases, as they are on
 * the screen now.
 *
 * @param container - The element with the images, such as the tiles of a layer.
 * @param event - Where to look.
 * @param distance - How far around the event to look, in pixels of the page.
 * @returns `undefined` when that cannot be known, such as for images that cannot be read.
 */
export function isDrawnNear(
  container: Element,
  { clientX, clientY }: MouseEvent,
  distance: number,
): boolean | undefined {
  const reach = Math.max(0, Math.ceil(distance));
  const size = 2 * reach + 1;
  const [left, top] = [Math.floor(clientX) - reach, Math.floor(clientY) - reach];
  const shown = [...container.querySelectorAll("img, canvas, .leaflet-tile")]
    .map((element) => ({ element, rect: element.getBoundingClientRect() }))
    .filter(
      ({ rect }) =>
        rect.left < left + size && rect.right > left && rect.top < top + size && rect.bottom > top,
    );
  if (shown.length === 0) {
    return false;
  }
  reader ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!reader || shown.some(({ element }) => !isPicture(element) || unreadable.has(element))) {
    return undefined;
  }
  const { canvas } = reader;
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  reader.clearRect(0, 0, size, size);
  for (const { element, rect } of shown) {
    // One that is not loaded, or broken, has no size.
    if (isPicture(element) && !(element instanceof HTMLImageElement && !element.naturalWidth)) {
      reader.drawImage(element, rect.left - left, rect.top - top, rect.width, rect.height);
    }
  }
  try {
    const { data } = reader.getImageData(0, 0, size, size);
    return hasInk(data, size, distance);
  } catch {
    // What is drawn from another origin makes the canvas unreadable for good.
    reader = undefined;
    for (const { element } of shown) {
      unreadable.add(element);
    }
    return undefined;
  }
}

/** Whether a pixel is not transparent, in a circle in the middle of a square. */
function hasInk(data: Uint8ClampedArray, size: number, distance: number): boolean {
  const middle = (size - 1) / 2;
  for (let index = 0; index < size * size; index += 1) {
    const x = (index % size) - middle;
    const y = Math.floor(index / size) - middle;
    if (data[index * 4 + 3] !== 0 && Math.hypot(x, y) <= Math.max(0, distance)) {
      return true;
    }
  }
  return false;
}
