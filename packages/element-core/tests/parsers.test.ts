// @vitest-environment jsdom
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  namesIn,
  parseBoolean,
  parseBooleanOrString,
  parseEnum,
  parseJson,
  parseLatLng,
  parseLatLngBounds,
  parseNumber,
  parseNumbers,
  type Parser,
  parseRecord,
  parseString,
  parseStringOrFalse,
  parseStringOrStrings,
} from "../src/index.js";

const all = <V>(parse: Parser<V>, ...texts: readonly string[]) => texts.map(parse);

describe("the parsers of attributes", () => {
  it("read text, numbers and switches", () => {
    expect(all(parseString, "", " a ")).toEqual(["", " a "]);
    expect(all(parseNumber, "3", " -1.5e3 ", "0", "", " ", "3px", "Infinity")).toEqual([
      3,
      -1500,
      0,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(all(parseBoolean, "", "true", "no", " False ")).toEqual([true, true, true, false]);
  });

  it("read lists of numbers and JSON", () => {
    expect(all(parseNumbers, "1, 2", "[3, 4]", "5", "1,,2", "[1, null]", "[1")).toEqual([
      [1, 2],
      [3, 4],
      [5],
      undefined,
      undefined,
      undefined,
    ]);
    expect(all(parseJson, `{"a":1}`, "{")).toEqual([{ a: 1 }, undefined]);
  });

  it("read one of some words, and what can be a word or a switch", () => {
    const parseSize = parseEnum("small", "large");
    expectTypeOf(parseSize).toEqualTypeOf<Parser<"small" | "large">>();
    expect(all(parseSize, " large ", "huge")).toEqual(["large", undefined]);
    expect(all(parseStringOrFalse(parseSize), "FALSE", "small", "huge")).toEqual([
      false,
      "small",
      undefined,
    ]);
    expect(all(parseBooleanOrString, "", "TRUE", " false", "maybe")).toEqual([
      true,
      true,
      false,
      "maybe",
    ]);
  });

  it("read one text or several", () => {
    expect(all(parseStringOrStrings, "abc", `["a", "b"]`, `[1]`, "[a")).toEqual([
      "abc",
      ["a", "b"],
      "[1]",
      "[a",
    ]);
  });

  it("read places and areas", () => {
    expect(all(parseLatLng, "46.8, 8.2", "[46.8, 8.2, 400]", "1", "1, 2, 3, 4", "a, b")).toEqual([
      [46.8, 8.2],
      [46.8, 8.2, 400],
      undefined,
      undefined,
      undefined,
    ]);
    const box = [
      [1, 2],
      [3, 4],
    ];
    expect(
      all(parseLatLngBounds, "1, 2, 3, 4", "[[1, 2], [3, 4]]", "[[1, 2]]", "1, 2", "[[1], [2]]"),
    ).toEqual([box, box, undefined, undefined, undefined]);
  });

  it("read an object of plain values", () => {
    expect(
      all(parseRecord, `{"a": 1, "b": "c", "d": true}`, `{"a": [1]}`, "[1]", "null", "{"),
    ).toEqual([{ a: 1, b: "c", d: true }, undefined, undefined, undefined, undefined]);
  });
});

describe("namesIn", () => {
  it("gives the names of a list, if there is one", () => {
    expect(namesIn("roads, 5,,rivers ")).toEqual(["roads", "5", "rivers"]);
    expect(namesIn("")).toEqual([]);
    expect(namesIn(undefined)).toBeUndefined();
  });
});
