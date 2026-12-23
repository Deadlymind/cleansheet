import { describe, expect, it } from "vitest";
import { type Kept, readKept, readsNow } from "./kept";

const kept: Kept = {
  reads: readsNow,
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
  it("comes back from the version before, which read some files in another way", () => {
    const { reads, ...before } = JSON.parse(JSON.stringify(kept)) as Kept;
    expect(reads).toBe(2);
    expect(readKept(before)).toEqual({ ...kept, work: { sheet: "", sheets: { "": { ...kept.work.sheets[""], reading: { separator: ";", heading: 2, old: true } } } } });
    // What nobody has worked on is read in the new way.
    const untouched = { ...before, work: { sheet: "", sheets: { "": { reading: {}, steps: [] } } } };
    expect(readKept(untouched)?.work.sheets[""]?.reading).toEqual({});
    // It stays like that when it is written and read again.
    expect(readKept(readKept(before))).toEqual(readKept(before));
  });
  it.each([[[0, 6, 18], { cuts: [0, 6, 18] }], [[6, 18], {}], [[0, 6, 6], {}], [[0, "6"], {}], [[], {}]])("takes only widths that can be cut: %j", (cuts, reading) => {
    expect(readKept({ ...kept, work: { sheet: "", sheets: { "": { reading: { cuts }, steps: [] } } } })?.work.sheets[""]?.reading).toEqual(reading);
  });
  it.each([[undefined], ["text"], [{}], [{ ...kept, work: null }], [{ ...kept, work: { sheet: "", sheets: { "": { reading: {}, steps: [{ id: "a", kind: "explode" }] } } } }]])("is left alone when it cannot be used: %j", (value) => {
    expect(readKept(value)).toBeNull();
  });
  it("puts the usual in place of what is odd", () => {
    const odd = { ...kept, sample: "shoes", widths: { a: -4, b: "wide", c: 90 }, options: { kind: "pdf", mark: "yes" }, marks: 7, work: { sheet: "", sheets: { "": { reading: { encoding: "klingon", separator: "@", heading: -1 }, steps: [] } } } };
    expect(readKept(odd)).toMatchObject({ sample: null, widths: { c: 90 }, options: {}, marks: { chosen: [], refused: [] }, work: { sheets: { "": { reading: {} } } } });
  });
});
