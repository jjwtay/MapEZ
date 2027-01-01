// @vitest-environment jsdom
import { describe, expect, expectTypeOf, it } from "vitest";
import { readGml } from "../src/gml.js";
import type { WMSTileLayerElement } from "../src/index.js";
import type { WMTSTileLayerElement as WMTS } from "../src/wmts.js";

describe("readGml", () => {
  it("is a readInfo for layers of servers", async () => {
    expectTypeOf(readGml).toExtend<NonNullable<WMSTileLayerElement["readInfo"]>>();
    expectTypeOf(readGml).toExtend<NonNullable<WMTS["readInfo"]>>();
    const features = await readGml(
      `<msGMLOutput><roads_layer><roads_feature><name>A1</name></roads_feature></roads_layer></msGMLOutput>`,
    );
    expect(features).toMatchObject([{ layer: "roads", properties: { name: "A1" } }]);
  });
});
