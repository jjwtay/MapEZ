import { afterEach, beforeEach, vi } from "vitest";

/** Half the width of the world in web mercator, in meters. */
export const HALF = 20037508.342789244;

interface Level {
  readonly id: string;
  readonly scale: number;
  readonly corner: string;
  readonly size: number;
}

/** Levels of web mercator, by their zooms. */
export const levels = (
  zooms: readonly number[],
  { size = 256, corner = `${-HALF} ${HALF}`, id = (zoom: number): string => String(zoom) } = {},
): readonly Level[] =>
  zooms.map((zoom) => ({ id: id(zoom), scale: 559082264.0287178 / 2 ** zoom, corner, size }));

export const upTo = (count: number): readonly number[] =>
  Array.from({ length: count }, (_, i) => i);

const matrixSet = (id: string, crs: string, all: readonly Level[]): string =>
  `<TileMatrixSet><ows:Identifier>${id}</ows:Identifier><ows:SupportedCRS>${crs}</ows:SupportedCRS>${all
    .map(
      (one) => `<TileMatrix><ows:Identifier>${one.id}</ows:Identifier>
        <ScaleDenominator>${one.scale}</ScaleDenominator><TopLeftCorner>${one.corner}</TopLeftCorner>
        <TileWidth>${one.size}</TileWidth><TileHeight>${one.size}</TileHeight>
        <MatrixWidth>4194304</MatrixWidth><MatrixHeight>4194304</MatrixHeight></TileMatrix>`,
    )
    .join("")}</TileMatrixSet>`;

interface LayerOptions {
  readonly name?: string;
  readonly styles?: readonly string[];
  readonly formats?: readonly string[];
  readonly infoFormats?: readonly string[];
  /** The matrix sets, with the XML of their limits. */
  readonly links?: Readonly<Record<string, string>>;
  readonly boxes?: readonly string[];
  /** The name of a dimension and its default. */
  readonly dimensions?: Readonly<Record<string, string>>;
  /** Without one, the layer is asked with parameters. */
  readonly template?: string;
  readonly more?: string;
}

/** A layer. The first style is not the default one. */
export const layer = ({
  name = "roads",
  styles = ["night", "day"],
  formats = ["image/png", "image/jpeg"],
  infoFormats = [],
  links = { web: "" },
  boxes = [],
  dimensions = {},
  template = "https://tiles.example/{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}",
  more = "",
}: LayerOptions = {}): string => `<Layer><ows:Title>${name}</ows:Title>
  ${boxes
    .map((box) => {
      const [lower = "", upper = ""] = box.split(", ");
      return `<ows:WGS84BoundingBox><ows:LowerCorner>${lower}</ows:LowerCorner><ows:UpperCorner>${upper}</ows:UpperCorner></ows:WGS84BoundingBox>`;
    })
    .join("")}
  <ows:Identifier>${name}</ows:Identifier>
  ${styles.map((style, i) => `<Style isDefault="${i === 1}"><ows:Identifier>${style}</ows:Identifier></Style>`).join("")}
  ${formats.map((format) => `<Format>${format}</Format>`).join("")}
  ${infoFormats.map((format) => `<InfoFormat>${format}</InfoFormat>`).join("")}
  ${Object.entries(dimensions)
    .map(
      ([id, value]) =>
        `<Dimension><ows:Identifier>${id}</ows:Identifier><Default>${value}</Default><Value>${value}</Value></Dimension>`,
    )
    .join("")}
  ${Object.entries(links)
    .map(
      ([set, limits]) =>
        `<TileMatrixSetLink><TileMatrixSet>${set}</TileMatrixSet>${limits && `<TileMatrixSetLimits>${limits}</TileMatrixSetLimits>`}</TileMatrixSetLink>`,
    )
    .join("")}
  ${formats
    .filter(() => template !== "")
    .map(
      (format) =>
        `<ResourceURL format="${format}" resourceType="tile" template="${template}.${format.split("/")[1]}"/>`,
    )
    .join("")}${more}</Layer>`;

/** What a layer has of a level. */
export const limit = (level: string, rows: string, columns: string): string => {
  const [minRow, maxRow] = rows.split("-");
  const [minColumn, maxColumn] = columns.split("-");
  return `<TileMatrixLimits><TileMatrix>${level}</TileMatrix><MinTileRow>${minRow}</MinTileRow><MaxTileRow>${maxRow}</MaxTileRow><MinTileCol>${minColumn}</MinTileCol><MaxTileCol>${maxColumn}</MaxTileCol></TileMatrixLimits>`;
};

/** Where to ask with parameters. */
const operation = (name: string): string =>
  `<ows:Operation name="${name}"><ows:DCP><ows:HTTP><ows:Get xlink:href="https://kvp.example/wmts?"/></ows:HTTP></ows:DCP></ows:Operation>`;

export const WEB = matrixSet("web", "urn:ogc:def:crs:EPSG:6.18.3:3857", levels(upTo(20)));
export { matrixSet };

export const capabilities = (layers = layer(), sets = WEB): string =>
  `<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.0.0">
    <ows:OperationsMetadata>${operation("GetTile")}${operation("GetFeatureInfo")}</ows:OperationsMetadata>
    <Contents>${layers}${sets}</Contents></Capabilities>`;

/** All requests so far. */
export const asks: { readonly url: URL; readonly init: RequestInit }[] = [];

/** What the server answers: its description, and what is at a place. */
export const server = {
  describe: (): Response | Promise<Response> => new Response(capabilities()),
  info: (): Response | Promise<Response> =>
    Response.json({ type: "FeatureCollection", features: [] }),
};

const isInfo = ({ href }: URL): boolean => /getfeatureinfo|\/info\//i.test(href);

/** The requests for what is at a place. */
export const infoAsks = (): typeof asks => asks.filter(({ url }) => isInfo(url));

/** Stands in for a server, and for the size that jsdom does not give a map. */
export function useWMTS(): void {
  const first = { ...server };
  beforeEach(() => {
    asks.length = 0;
    Object.assign(server, first);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    vi.stubGlobal("devicePixelRatio", 1);
    vi.stubGlobal("fetch", async (address: string, init: RequestInit = {}) => {
      const url = new URL(address);
      asks.push({ url, init });
      return isInfo(url) ? server.info() : server.describe();
    });
  });
  afterEach(() => {
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}
