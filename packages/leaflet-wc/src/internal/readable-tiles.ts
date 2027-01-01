import type { TileLayer } from "leaflet";

/**
 * Loads the images of a layer so that their pixels can be read. A server has to allow that. When it
 * does not, they are loaded as without this, and cannot be read.
 *
 * @param layer - The layer, which is not on a map yet.
 */
export function makeReadable(layer: TileLayer): void {
  const { options } = layer;
  options.crossOrigin = "";
  /** Whether the server allows it, as far as that is known. */
  let isAllowed = false;
  layer.on("tileloadstart", ({ tile }) => {
    if (!(tile instanceof HTMLImageElement)) {
      return;
    }
    const url = tile.getAttribute("src");
    /** Leaflet takes the address away from a tile that is not needed any more. */
    const isWanted = (): boolean => url !== null && tile.getAttribute("src") === url;
    tile.addEventListener("load", () => {
      if (isWanted() && !isAllowed) {
        isAllowed = tile.crossOrigin !== null;
        options.crossOrigin = isAllowed && "";
      }
    });
    tile.addEventListener(
      "error",
      (event) => {
        // The browser does not say why. So it is tried once without.
        if (url !== null && isWanted() && !isAllowed && tile.crossOrigin !== null) {
          event.stopImmediatePropagation();
          tile.crossOrigin = null;
          tile.src = url;
        }
      },
      // Comes before Leaflet, which would take the tile for broken.
      { capture: true },
    );
  });
}
