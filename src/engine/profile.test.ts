import { describe, expect, it } from "vitest";
import { profileOf, shapeOf } from "./profile";

describe("column profiles", () => {
  it.each<[string, string, string[]]>([
    ["number", "Sum", ["1,200", "80", "$5.50", "n/a", "7", "8", "9", "10"]],
    ["date", "Joined", ["2026-03-04", "3 Mar 2026", "04/05/2026"]],
    ["phone", "Phone", ["(212) 555-0143", "212.555.0144", "+44 20 7946 0123"]],
    ["phone", "Phone", ["2125550143", "2125550144"]],
    ["number", "Account", ["2125550143", "2125550144"]],
    ["email", "Mail", ["a@x.org", "b@x", "c@y.org", "d@y.org"]],
    ["web", "Site", ["https://example.org", "www.example.com/a"]],
    ["yesno", "Paid", ["yes", "no", "Yes", ""]],
    ["code", "SKU", ["AB-001", "AB-002", "XX-9"]],
    ["code", "ZIP", ["00042", "10115", "02134"]],
    ["text", "Hotel", ["Grand", "Budapest"]],
    ["empty", "Notes", ["", " ", "\u00a0"]],
  ])("sees that a column holds: %s", (kind, heading, cells) => {
    expect(profileOf(cells, heading).kind).toBe(kind);
  });

  it("counts filled and different cells", () => {
    expect(profileOf(["a", "a", "", " ", "b"], "X")).toMatchObject({ rows: 5, filled: 3, distinct: 2 });
  });

  it("adds up a column the way it writes its numbers", () => {
    // By hand: 999.50 + 1234 + 2500 + 12.50 + 1000000 = 1004746, and a fifth of it
    const german = profileOf(["999,50", "1.234", "2.500", "12,5", "1.000.000"], "Betrag");
    expect(german).toMatchObject({ kind: "number", decimal: ",", open: 0, sum: 1004746, ends: ["12.5", "1000000"] });
    expect(german.mean).toBeCloseTo(200949.2, 6);
    const english = profileOf(["1,200.50", "80", "n/a", "$5.50"], "Sum");
    expect(english).toMatchObject({ decimal: ".", sum: 1286, fits: 3, rest: 1 });
  });
  it("names no sum that could be wrong", () => {
    expect(profileOf(["1.234", "2.500", "900"], "Sum")).toMatchObject({ kind: "number", decimal: null, open: 2, sum: null, mean: null });
    expect(profileOf(["10%", "7", "12%"], "Share")).toMatchObject({ open: 0, sum: null, mean: null });
    expect(profileOf(["$10", "7 €"], "Price")).toMatchObject({ sum: null });
  });
  it("counts the dates that can be read in two ways", () => {
    expect(profileOf(["03/04/2026", "2026-05-06", "04/04/2026"], "Day")).toMatchObject({ kind: "date", open: 1 });
    expect(profileOf(["03/04/2026", "13/05/2026"], "Day")).toMatchObject({ open: 0, ends: ["2026-04-03", "2026-05-13"] });
    expect(profileOf(["12/05/45", "3 March 1961", "9 June 1978"], "Born")).toMatchObject({ open: 1 });
    expect(profileOf(["13/05/45", "3 March 1961", "9 June 1978"], "Born")).toMatchObject({ open: 0, ends: ["1945-05-13", "1978-06-09"] });
  });

  it("puts every number into exactly one bar", () => {
    const cells = Array.from({ length: 500 }, (_, index) => String(((index * 37) % 211) / 10));
    const profile = profileOf(cells, "X");
    expect(profile.chart).toBe("range");
    expect(profile.bars.length).toBeLessThan(15);
    expect(profile.bars.reduce((sum, bar) => sum + bar.count, 0) + profile.rest).toBe(500);
    expect(Number(profile.bars[0].from)).toBe(0);
    expect(profile.ends).toEqual(["0", "21"]);
  });
  it("gives small whole numbers a bar each", () => {
    expect(profileOf(["3", "1", "3", "5"], "X").bars.map(({ from, count }) => [from, count])).toEqual([["1", 1], ["2", 0], ["3", 2], ["4", 0], ["5", 1]]);
    expect(profileOf(["7", "7"], "X").bars).toEqual([{ from: "7", to: "7", count: 2 }]);
  });
  it("groups dates by day, month or year", () => {
    const months = profileOf(["2025-01-05", "2025-01-20", "2025-06-01", "2025-12-31"], "Day");
    expect(months.bars).toHaveLength(12);
    expect(months.bars[0]).toEqual({ from: "2025-01-01", to: "2025-01-31", count: 2 });
    expect(months.ends).toEqual(["2025-01-05", "2025-12-31"]);
    const years = profileOf(["1950-01-05", "2025-01-20"], "Day");
    expect(years.bars.length).toBeLessThan(18);
    expect(years.bars.reduce((sum, bar) => sum + bar.count, 0)).toBe(2);
    expect(profileOf(["2025-03-01", "2025-03-03"], "Day").bars).toHaveLength(3);
  });
  it("shows the most frequent texts, or lengths when all are different", () => {
    expect(profileOf(["b", "a", "b"], "X")).toMatchObject({ chart: "values", bars: [{ from: "b", count: 2 }, { from: "a", count: 1 }], rest: 0 });
    const names = Array.from({ length: 30 }, (_, index) => `name ${"x".repeat(index % 7)}${String.fromCharCode(97 + (index % 26))}${index > 25 ? "z" : ""}`);
    expect(profileOf([...new Set(names)], "X").chart).toBe("lengths");
  });
  it("describes how values are built", () => {
    expect(shapeOf("(212) 555-0143", "phone")).toBe("(999) 999-9999");
    expect(shapeOf("AB-001", "code")).toBe("AA-999");
    expect(shapeOf("Ada Lovelace", "text")).toBe("Aa Aa");
    expect(shapeOf("NEW YORK 12", "text")).toBe("AA AA 9");
  });
});
