// @vitest-environment jsdom
import { domParserAdapter } from "@xmlez/adapter-domparser";
import { parseCapabilities } from "@wms-ts/parser";
import { parseFeatureInfo } from "@wms-ts/feature-info";
import { describe, expect, it } from "vitest";
import {
  featureRows,
  gmlFormat,
  mapPixel,
  tileUrl,
  type WmsService,
  wmsService,
} from "../../demo/wms/service.js";

const link = (href: string): string =>
  `<OnlineResource xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="${href}"/>`;
const operation = (name: string, formats: readonly string[]): string =>
  `<${name}>${formats.map((format) => `<Format>${format}</Format>`).join("")}<DCPType><HTTP><Get>${link(
    `https://ows.example/${name}?SERVICE=WMS&amp;`,
  )}</Get></HTTP></DCPType></${name}>`;

function serviceOf(
  options: { formats?: readonly string[]; map?: readonly string[] } = {},
): WmsService {
  const { formats = ["text/html", "application/vnd.ogc.gml"], map = ["image/jpeg", "image/png"] } =
    options;
  const xml = `<WMS_Capabilities version="1.3.0" xmlns="http://www.opengis.net/wms">
    <Service><Name>WMS</Name><Title>A server</Title>${link("https://ows.example/")}</Service>
    <Capability>
      <Request>${operation("GetCapabilities", ["text/xml"])}${operation("GetMap", map)}${
        formats.length > 0 ? operation("GetFeatureInfo", formats) : ""
      }</Request>
      <Exception><Format>XML</Format></Exception>
      <Layer>
        <Title>All</Title>
        <CRS>EPSG:3857</CRS>
        <EX_GeographicBoundingBox><westBoundLongitude>5</westBoundLongitude><eastBoundLongitude>15</eastBoundLongitude><southBoundLatitude>47</southBoundLatitude><northBoundLatitude>55</northBoundLatitude></EX_GeographicBoundingBox>
        <Layer queryable="1">
          <Name>rain</Name><Title>Rain</Title>
          <Dimension name="time" units="ISO8601" default="current">2024-01-01/2024-01-02/PT1H</Dimension>
          <Style><Name>blue</Name><Title>Blue</Title><LegendURL width="20" height="20"><Format>image/png</Format>${link("https://ows.example/blue.png")}</LegendURL></Style>
        </Layer>
        <Layer><Title>Group</Title><Layer><Name>roads</Name><Title>Roads</Title></Layer></Layer>
      </Layer>
    </Capability>
  </WMS_Capabilities>`;
  return wmsService(parseCapabilities(xml, domParserAdapter));
}

describe("wmsService", () => {
  it("lists the layers with a name, with what they inherit", () => {
    const service = serviceOf();
    expect(service.title).toBe("A server");
    expect(service.layers).toEqual([
      {
        name: "rain",
        title: "Rain",
        depth: 1,
        queryable: true,
        styles: [{ name: "blue", title: "Blue", legend: "https://ows.example/blue.png" }],
        bounds: [
          [47, 5],
          [55, 15],
        ],
        time: { initial: "current", extent: "2024-01-01/2024-01-02/PT1H" },
      },
      {
        name: "roads",
        title: "Roads",
        depth: 2,
        queryable: false,
        styles: [],
        bounds: [
          [47, 5],
          [55, 15],
        ],
      },
    ]);
  });

  it("has the URL and the format of each request", () => {
    const service = serviceOf();
    expect(service.map).toEqual({
      url: "https://ows.example/GetMap?SERVICE=WMS&",
      format: "image/png",
    });
    expect(service.info).toEqual({
      url: "https://ows.example/GetFeatureInfo?SERVICE=WMS&",
      format: "application/vnd.ogc.gml",
    });
  });

  it("takes the first format of a server without PNG", () => {
    expect(serviceOf({ map: ["image/jpeg", "image/gif"] }).map.format).toBe("image/jpeg");
  });

  it("has no feature info when the server has none, or none in GML", () => {
    expect(serviceOf({ formats: [] }).info).toBeUndefined();
    expect(serviceOf({ formats: ["text/html", "text/xml"] }).info).toBeUndefined();
  });
});

describe("gmlFormat", () => {
  // MapServer leaves the geometry out of application/vnd.ogc.gml.
  it.each([
    [["application/vnd.ogc.gml", "text/xml; subtype=gml/3.1.1"], "text/xml; subtype=gml/3.1.1"],
    [
      ["text/xml; subtype=gml/3.1.1", "text/xml; subtype=gml/3.2.1", "application/vnd.ogc.gml"],
      "text/xml; subtype=gml/3.2.1",
    ],
    [["application/vnd.ogc.gml", "application/vnd.ogc.gml/3.1.1"], "application/vnd.ogc.gml/3.1.1"],
    [["text/plain", "application/vnd.ogc.gml"], "application/vnd.ogc.gml"],
    [["text/plain", "text/xml", "application/geo+json"], undefined],
  ])("takes the newest GML of %j", (formats, expected) => {
    expect(gmlFormat(formats)).toBe(expected);
  });
});

describe("tileUrl", () => {
  it("leaves out what Leaflet adds itself, and keeps the rest", () => {
    expect(tileUrl("https://ows.example/wms?map=/a.map&SERVICE=WMS&version=1.1.1&")).toBe(
      "https://ows.example/wms?map=/a.map",
    );
    expect(tileUrl("https://ows.example/wms?SERVICE=WMS&")).toBe("https://ows.example/wms");
    expect(tileUrl("https://ows.example/wms")).toBe("https://ows.example/wms");
  });
});

describe("mapPixel", () => {
  it("gives a whole pixel that is on the map", () => {
    const size = { x: 400, y: 300 };
    expect(mapPixel({ x: 10.7, y: 20.2 }, size)).toEqual({ i: 10, j: 20 });
    expect(mapPixel({ x: 400, y: -0.4 }, size)).toEqual({ i: 399, j: 0 });
  });
});

describe("featureRows", () => {
  it("has the text properties of every feature", () => {
    const xml = `<msGMLOutput xmlns:gml="http://www.opengis.net/gml"><roads_layer><roads_feature><gml:boundedBy><gml:Box srsName="EPSG:3857"><gml:coordinates>1,2 3,4</gml:coordinates></gml:Box></gml:boundedBy><name>A1</name><lanes></lanes></roads_feature><roads_feature><name>A2</name></roads_feature></roads_layer></msGMLOutput>`;
    expect(featureRows(parseFeatureInfo(xml, domParserAdapter))).toEqual([
      {
        name: "roads_feature",
        properties: [
          ["name", "A1"],
          ["lanes", ""],
        ],
      },
      { name: "roads_feature", properties: [["name", "A2"]] },
    ]);
  });
});
