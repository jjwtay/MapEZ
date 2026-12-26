import { parseKml } from "@kml-ts/parser";
import { saxAdapter } from "@xmlez/adapter-sax";
import { expect, it } from "vitest";
import { facesOf } from "../src/internal/faces.js";

const kml = (inside: string) =>
  parseKml(
    `<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
      <Style id="s"><LineStyle><color>ff0000ff</color><width>3</width></LineStyle><PolyStyle><color>80ff0000</color></PolyStyle></Style>
      <Placemark><styleUrl>#s</styleUrl>${inside}</Placemark></Document></kml>`,
    saxAdapter,
  );
const ring = (name: string, text: string) =>
  `<${name}><LinearRing><coordinates>${text}</coordinates></LinearRing></${name}>`;
/** The files of the demo, as text. */
const FILES = import.meta.glob<string>("../../public/kml/*.kml", {
  query: "?raw",
  import: "default",
  eager: true,
});
const TRIANGLE = "0,0,100 1,0,100 0,1,100 0,0,100";

it("has a face for a polygon, with its heights and style", () => {
  const text = `<Polygon><altitudeMode>absolute</altitudeMode>${ring("outerBoundaryIs", TRIANGLE)}</Polygon>`;
  expect(facesOf(kml(text))).toEqual([
    {
      rings: [
        [
          [0, 0, 100],
          [1, 0, 100],
          [0, 1, 100],
        ],
      ],
      fill: { red: 0, green: 0, blue: 255, alpha: 128 / 255 },
      stroke: { red: 255, green: 0, blue: 0, alpha: 1 },
      lineWidth: 3,
    },
  ]);
});

it("puts a polygon without an altitude mode on the ground", () => {
  const [face] = facesOf(kml(`<Polygon>${ring("outerBoundaryIs", TRIANGLE)}</Polygon>`));
  expect(face?.rings[0]?.map(([, , altitude]) => altitude)).toEqual([0, 0, 0]);
});

it("has a wall down to the ground for each edge when it is extruded, also of a hole", () => {
  const hole = ring("innerBoundaryIs", "0.1,0.1,100 0.2,0.1,100 0.1,0.2,100 0.1,0.1,100");
  const text = `<Polygon><extrude>1</extrude><altitudeMode>relativeToGround</altitudeMode>${ring("outerBoundaryIs", TRIANGLE)}${hole}</Polygon>`;
  const faces = facesOf(kml(text));
  expect(faces).toHaveLength(7);
  expect(faces[1]?.rings).toEqual([
    [
      [0, 0, 100],
      [1, 0, 100],
      [1, 0, 0],
      [0, 0, 0],
    ],
  ]);
});

it("finds the polygons in groups, and leaves out what is not one", () => {
  const one = `<Polygon>${ring("outerBoundaryIs", TRIANGLE)}</Polygon>`;
  const text = `<MultiGeometry>${one}<Point><coordinates>0,0</coordinates></Point><MultiGeometry>${one}</MultiGeometry></MultiGeometry>`;
  expect(facesOf(kml(text))).toHaveLength(2);
});

it.each([
  ["google-samples", 60],
  ["airspace", 300],
  ["storms", 600],
])("reads the file %s of the demo", (name, atLeast) => {
  const faces = facesOf(parseKml(FILES[`../../public/kml/${name}.kml`] ?? "", saxAdapter));
  expect(faces.length).toBeGreaterThan(atLeast);
  expect(faces.flatMap(({ rings }) => rings.flat(2)).every(Number.isFinite)).toBe(true);
});
