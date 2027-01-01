// @vitest-environment jsdom
import type { LayerFeature } from "@mapez/client-core";
import { describe, expect, expectTypeOf, it } from "vitest";
import { readGml } from "../src/gml.js";
import type { AskWMSOptions } from "../src/index.js";

const GML = `xmlns:gml="http://www.opengis.net/gml"`;
const POINT = `<gml:Point srsName="EPSG:3857"><gml:coordinates>1,2</gml:coordinates></gml:Point>`;

describe("readGml", () => {
  it("reads the GML of a MapServer", async () => {
    const features = await readGml(
      `<msGMLOutput ${GML}><roads_layer><gml:name>Roads</gml:name>
        <roads_feature><geom>${POINT}</geom><name>A1</name><sign>E30</sign><sign>E35</sign></roads_feature>
      </roads_layer></msGMLOutput>`,
    );
    expect(features).toMatchObject([
      { layer: "roads", properties: { name: "A1", sign: ["E30", "E35"] } },
    ]);
    expect(features[0]?.properties).not.toHaveProperty("geom");
    expect(features[0]?.source).toMatchObject({ kind: "Feature", name: "roads_feature" });
  });

  it("reads the GML of others, with ids", async () => {
    const features = await readGml(
      `<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs" ${GML} xmlns:topp="urn:topp">
        <gml:featureMember><topp:roads fid="roads.1"><topp:name>A1</topp:name></topp:roads></gml:featureMember>
      </wfs:FeatureCollection>`,
    );
    expect(features).toMatchObject([{ layer: "roads", id: "roads.1", properties: { name: "A1" } }]);
  });

  it("reads the XML of an ArcGIS Server", async () => {
    const features = await readGml(
      `<FeatureInfoResponse xmlns="http://www.esri.com/wms" version="1.3.0"><FeatureInfoCollection layername="Topo"><FeatureInfo>
        <Field><FieldName>RGB.Red</FieldName><FieldValue>247</FieldValue></Field>
      </FeatureInfo></FeatureInfoCollection></FeatureInfoResponse>`,
    );
    expect(features).toMatchObject([{ layer: "Topo", properties: { "RGB.Red": "247" } }]);
  });

  it("gives no features for an empty answer, and rejects what it cannot read", async () => {
    expect(await readGml(`<msGMLOutput ${GML}></msGMLOutput>`)).toEqual([]);
    await expect(readGml("<html></html>")).rejects.toThrow("html");
  });

  it("is a readInfo", () => {
    expectTypeOf(readGml).returns.toEqualTypeOf<Promise<readonly LayerFeature[]>>();
    expectTypeOf(readGml).toExtend<NonNullable<AskWMSOptions["readInfo"]>>();
  });
});
