/** Writes the KML files of the demo that are made up: `npm run kml -w @mapez/demo-cesium-view`. */
import { writeFileSync } from "node:fs";

const FEET = 0.3048;
/** Meters of one degree of latitude. */
const DEGREE = 111_320;

/** A ring of points around a place, whose radius can change with the angle. */
function ring([lng, lat], radius, count = 48, wobble = () => 1) {
  return Array.from({ length: count }, (_, index) => {
    const angle = (2 * Math.PI * index) / count;
    const length = (radius * wobble(angle)) / DEGREE;
    return [
      lng + (length * Math.cos(angle)) / Math.cos((lat * Math.PI) / 180),
      lat + length * Math.sin(angle),
    ];
  });
}

const line = (points, altitude) =>
  [...points, points[0]]
    .map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)},${Math.round(altitude)}`)
    .join(" ");

const boundary = (name, text) =>
  `<${name}><LinearRing><coordinates>${text}</coordinates></LinearRing></${name}>`;

const polygon = (outer, inner = "") =>
  `<Polygon><altitudeMode>absolute</altitudeMode>${boundary("outerBoundaryIs", outer)}${inner && boundary("innerBoundaryIs", inner)}</Polygon>`;

const at = ([x, y], z) => `${x.toFixed(6)},${y.toFixed(6)},${Math.round(z)}`;

/** The walls between two heights, one polygon for each edge. */
const walls = (points, floor, ceiling) =>
  points.map((from, index) => {
    const to = points[(index + 1) % points.length];
    return polygon(
      [at(from, floor), at(to, floor), at(to, ceiling), at(from, ceiling), at(from, floor)].join(
        " ",
      ),
    );
  });

/** A solid between two heights, with a hole when there is an inner ring. */
function solid(name, style, outer, floor, ceiling, inner) {
  const flat = (altitude) => polygon(line(outer, altitude), inner && line(inner, altitude));
  const faces = [
    flat(floor),
    flat(ceiling),
    ...walls(outer, floor, ceiling),
    ...(inner ? walls(inner, floor, ceiling) : []),
  ];
  return `<Placemark><name>${name}</name><styleUrl>#${style}</styleUrl><MultiGeometry>\n${faces.join("\n")}\n</MultiGeometry></Placemark>`;
}

const style = (id, edge, fill) =>
  `<Style id="${id}"><LineStyle><color>${edge}</color><width>1</width></LineStyle><PolyStyle><color>${fill}</color></PolyStyle></Style>`;

function write(file, name, styles, placemarks) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${name}</name>\n${[...styles, ...placemarks].join("\n")}\n</Document></kml>\n`;
  writeFileSync(new URL(`../public/kml/${file}.kml`, import.meta.url), xml);
}

const airport = [-122.375, 37.619];
const rings = [9_000, 20_000, 32_000, 46_000].map((radius) => ring(airport, radius));
const floors = [0, 1_500, 3_000, 5_000].map((feet) => feet * FEET);
write(
  "airspace",
  "Made-up airspace in steps, not for navigation",
  [
    style("a", "ffff9040", "50ff9040"),
    style("b", "ffffb060", "40ffb060"),
    style("c", "ffffd080", "38ffd080"),
    style("d", "fffff0a0", "30fff0a0"),
  ],
  rings.map((outer, index) =>
    solid(
      `Step ${index + 1}`,
      "abcd"[index],
      outer,
      floors[index],
      10_000 * FEET,
      rings[index - 1],
    ),
  ),
);

const cells = [
  [[-98.4, 38.4], 16_000, 14_000, 1.3],
  [[-97.9, 38.75], 21_000, 12_500, 0.4],
  [[-97.3, 38.55], 13_000, 10_000, 2.2],
  [[-97.0, 39.0], 24_000, 13_500, 3.1],
  [[-98.0, 39.2], 11_000, 8_500, 5],
];
/** Each cell is a stack of slices, wider at the top as an anvil. */
write(
  "storms",
  "Made-up storm cells",
  [
    style("low", "ff50c050", "9050c050"),
    style("middle", "ff30c0f0", "8830c0f0"),
    style("high", "ff3050f0", "803050f0"),
  ],
  cells.flatMap(([place, radius, top, turn]) => {
    const wobble = (angle) =>
      1 + 0.18 * Math.sin(3 * angle + turn) + 0.09 * Math.sin(5 * angle - turn);
    return [
      ["low", 0.75, 1_500, 0.35],
      ["middle", 0.85, 0, 0.7],
      ["high", 1.3, 0, 1],
    ].map(([name, width, base, share], index, all) =>
      solid(
        name,
        name,
        ring(place, radius * width, 40, wobble),
        index === 0 ? base : top * all[index - 1][3],
        top * share,
      ),
    );
  }),
);
