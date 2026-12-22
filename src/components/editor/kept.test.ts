import { describe, expect, it } from "vitest";
import { type Kept, readKept } from "./kept";

const kept: Kept = {
  name: "a.csv",
  size: 120,
  language: "de",
  sample: null,
  work: { sheet: "", sheets: { "": { reading: { separator: ";", heading: 2 }, steps: [{ id: "a", off: true, kind: "blankRows" }, { id: "b", kind: "edit", cells: [{ row: 3, column: "c1", value: "x" }] }] } } },
  widths: { "\nc0": 240 },
  marks: { chosen: ["similar:c1"], refused: ["fillers"] },
  options: { kind: "xlsx", separator: ";", mark: false, numbers: false },
  title: "Clean",
};

describe("the stored work", () => {
  it("comes back as it was", () => {
    expect(readKept(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });
  it.each([[undefined], ["text"], [{}], [{ ...kept, work: null }], [{ ...kept, work: { sheet: "", sheets: { "": { reading: {}, steps: [{ id: "a", kind: "explode" }] } } } }]])("is left alone when it cannot be used: %j", (value) => {
    expect(readKept(value)).toBeNull();
  });
  it("puts the usual in place of what is odd", () => {
    const odd = { ...kept, sample: "shoes", widths: { a: -4, b: "wide", c: 90 }, options: { kind: "pdf", mark: "yes" }, marks: 7, work: { sheet: "", sheets: { "": { reading: { encoding: "klingon", separator: "@", heading: -1 }, steps: [] } } } };
    expect(readKept(odd)).toMatchObject({ sample: null, widths: { c: 90 }, options: {}, marks: { chosen: [], refused: [] }, work: { sheets: { "": { reading: {} } } } });
  });
});
