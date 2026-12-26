import { describe, expect, it } from "vitest";
import { decode, encode, PolygonPacker, readDegrees } from "../src/internal/polygon-set.js";

describe("a polygon set", () => {
  it("is the same after it was written to a file and read again", () => {
    const packer = new PolygonPacker();
    packer.add({
      name: "Ünö",
      polygons: [
        [
          [
            [0, 1],
            [2, 3],
            [4, -5],
            [0, 1],
          ],
        ],
      ],
    });
    packer.add({
      name: "Two",
      fill: "red",
      polygons: [
        [
          [
            [190, 80],
            [170, 80],
            [180, 70],
          ],
          [
            [179, 79],
            [181, 79],
            [180, 78],
          ],
        ],
        [[[7, 8]]],
      ],
    });
    const set = packer.finish();
    const parts = encode(set);
    const file = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
    let at = 0;
    for (const part of parts) {
      file.set(part, at);
      at += part.length;
    }
    expect(decode(file.buffer)).toEqual(set);
    expect([...set.areas]).toEqual([0, 1, 1]);
    expect([...set.polygonEnds]).toEqual([1, 3, 4]);
    expect([...set.ringEnds]).toEqual([4, 7, 10, 11]);
    const out = new Float64Array(6);
    readDegrees(set, 4, 7, out);
    expect([...out]).toEqual([190, 80, 170, 80, 180, 70]);
  });
});
