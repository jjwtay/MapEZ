/** The outlines of the countries, which Leaflet draws by itself: a check on where the plugin draws. */
import { Canvas, LatLng, Polyline } from "leaflet";

type LngLat = readonly [lng: number, lat: number];

/** @param url - The file of Natural Earth that `npm run data` made. */
export async function loadOutlines(url: string, pane: string): Promise<Polyline> {
  const response = await fetch(url);
  const rings = (await response.json()) as readonly (readonly LngLat[])[];
  return new Polyline(
    rings.map((ring) => ring.map(([lng, lat]) => new LatLng(lat, lng))),
    {
      pane,
      renderer: new Canvas({ pane }),
      interactive: false,
      color: "black",
      weight: 1.5,
    },
  );
}
