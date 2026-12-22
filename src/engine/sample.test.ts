import { describe, expect, it } from "vitest";
import { inspect } from "./findings";
import { profileOf } from "./profile";
import { openSource, readTable } from "./read";
import { branchFiles, contactsCsv, sampleFile, societyCsv } from "./sample";

describe("samples", () => {
  it("are the same on every visit", () => {
    expect(societyCsv()).toBe(societyCsv());
    expect(contactsCsv()).toBe(contactsCsv());
    expect(branchFiles()).toEqual(branchFiles());
    expect(branchFiles()).toHaveLength(5);
  });
  it("hold every kind of dirt the app can wash", async () => {
    const file = await sampleFile("socks");
    const { table } = await readTable(await openSource(file.name, new Uint8Array(await file.arrayBuffer())), "", {}, String);
    expect(table.rows.length).toBe(164);
    const kinds = new Set(inspect(table, table.columns.map(({ name }, place) => profileOf(table.cells[place], name))).map(({ kind }) => kind));
    expect(["letters", "spaces", "fillers", "blankRows", "blankColumns", "phones", "dates", "numbers", "emails", "case", "similar", "doubles", "strays"].filter((kind) => !kinds.has(kind as never))).toEqual([]);
  });
  it("use only phone numbers that are kept for fiction", () => {
    for (const text of [societyCsv(), ...branchFiles().map((file) => file.text)]) for (const [, line] of text.matchAll(/555[-. ]?(\d{4})(?!\d)/g)) expect(line).toMatch(/^01\d\d$/);
  });
  it("come as a workbook with two sheets too", async () => {
    const file = await sampleFile("orders");
    const source = await openSource(file.name, new Uint8Array(await file.arrayBuffer()));
    expect(source).toMatchObject({ kind: "book", sheets: ["Q3 Orders", "Sales Reps"] });
    const { table } = await readTable(source, "Sales Reps", {}, String);
    expect(table.cells[3][0]).toBe("02134");
  });
});
