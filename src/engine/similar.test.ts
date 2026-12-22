import { describe, expect, it } from "vitest";
import { distance, keyOf, merger, similarGroups } from "./similar";

const groups = (values: Record<string, number>) => similarGroups(new Map(Object.entries(values)));

describe("spellings of the same thing", () => {
  it("has one key for capitals, accents, signs and the order of words", () => {
    expect(new Set(["New York", "new york", "NEW-YORK", " New  York.", "York, New"].map(keyOf)).size).toBe(1);
    expect(keyOf("Zürich")).toBe(keyOf("ZURICH"));
    expect(keyOf("Straße")).toBe(keyOf("STRASSE"));
    expect(keyOf("O’Brien")).toBe(keyOf("obrien"));
    expect(keyOf("东京")).not.toBe(keyOf("北京"));
    expect(keyOf("--")).toBe("");
  });
  it("counts the letters that have to change", () => {
    expect(distance("berlin", "berlin", 2)).toBe(0);
    expect(distance("berlin", "berln", 2)).toBe(1);
    expect(distance("berlin", "brelin", 2)).toBe(1);
    expect(distance("kitten", "sitting", 3)).toBe(3);
    expect(distance("kitten", "sitting", 2)).toBe(3);
  });
  it("takes the most frequent spelling, then the most careful one", () => {
    expect(groups({ "new york": 1, "New York": 4, "New-York": 1 })).toEqual([{ to: "New York", spellings: [{ value: "New York", count: 4, sure: true }, { value: "new york", count: 1, sure: true }, { value: "New-York", count: 1, sure: true }] }]);
    expect(groups({ "new york": 5, "New York": 2 })).toMatchObject([{ to: "New York" }]);
    expect(groups({ "new york": 1, "New York": 1, "NEW YORK": 1 })).toMatchObject([{ to: "New York" }]);
    expect(groups({ BERLIN: 2, berlin: 1 })).toMatchObject([{ to: "Berlin" }]);
    expect(groups({ Zurich: 1, Zürich: 1 })).toMatchObject([{ to: "Zürich" }]);
    expect(groups({ " North": 3, north: 1, "North ": 1 })).toMatchObject([{ to: "North" }]);
  });
  it("asks before it merges words that only look alike", () => {
    expect(groups({ Manchester: 5, manchester: 1, Manchster: 2 })).toMatchObject([{ to: "Manchester", spellings: [{ value: "Manchester", sure: true }, { value: "manchester", sure: true }, { value: "Manchster", sure: false }] }]);
    expect(groups({ Austria: 3, Australia: 3 })).toEqual([]);
    expect(groups({ "Room 1": 3, "Room 2": 3, "Item 10": 1, "Item 11": 1 })).toEqual([]);
    expect(groups({ Anna: 2, Anne: 2, Rome: 1, Nome: 1 })).toEqual([]);
  });
  it("keeps people apart who share a name", () => {
    expect(groups({ "Lou Marlowe": 2, "Bo Marlowe": 1, "Pip Thistle": 1, "Kit Thistle": 1, "Tom Smith": 3, "Tim Smith": 2 })).toEqual([]);
    expect(groups({ "Ellis Moss": 2, "Elliss Moss": 1 })).toMatchObject([{ to: "Ellis Moss", spellings: [{ sure: true }, { value: "Elliss Moss", sure: false }] }]);
  });
  it("takes a rare letter in a short word for a slip", () => {
    expect(groups({ "Las Vegas": 12, "Los Vegas": 1 })).toMatchObject([{ to: "Las Vegas", spellings: [{ sure: true }, { value: "Los Vegas", sure: false }] }]);
    expect(groups({ "Las Vegas": 3, "Los Vegas": 2 })).toEqual([]);
    expect(groups({ "New York": 14, "Nwe York": 2 })).toMatchObject([{ to: "New York" }]);
  });
  it("is quick with thousands of different names", () => {
    const names = new Map(Array.from({ length: 4000 }, (_, index) => [`${String.fromCharCode(97 + (index % 26))}${(index * 7919).toString(36)} street${index % 7}`, 1]));
    const start = performance.now();
    similarGroups(names);
    expect(performance.now() - start).toBeLessThan(4000);
  });
});

describe("merging", () => {
  const chosen = [{ to: "New York", from: ["new york", "New-York"] }];
  it("writes the chosen spelling", () => {
    const merge = merger(chosen, false);
    expect(["new york", "New-York", "NEW YORK", "Boston", ""].map(merge)).toEqual(["New York", "New York", "NEW YORK", "Boston", ""]);
  });
  it("also catches next month’s spellings when asked", () => {
    const merge = merger(chosen, true);
    expect(["NEW YORK", "york new", "Boston", ""].map(merge)).toEqual(["New York", "New York", "Boston", ""]);
  });
});
