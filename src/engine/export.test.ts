import { describe, expect, it } from "vitest";
import { bookRows, endingFor, excelDay, exportDefaults, fileFromClipboard, fromClipboard, sheetName, toBook, toClipboard, toFile, toJson, toText } from "./export";
import { openSource, readTable } from "./read";
import { type Table, tableOf } from "./table";

const table = tableOf(["Name", "Note, long"], [["Ada", 'said "hi"'], ["Bob;", " two\nlines"], ["", "x"]]);

describe("writing files", () => {
  it("quotes only what needs it", () => {
    expect(toText(table, ",", false).join("")).toBe('Name,"Note, long"\r\nAda,"said ""hi"""\r\nBob;," two\nlines"\r\n,x');
    expect(toText(table, ";", true).join("")).toBe('\ufeffName;Note, long\r\nAda;"said ""hi"""\r\n"Bob;";" two\nlines"\r\n;x');
    expect(toText(tableOf(["A|B"], [["1"], [""]]), "|", false).join("")).toBe('"A|B"\r\n1\r\n""');
  });
  it("starts with the mark that Excel looks for, exactly once", async () => {
    const { file, cut } = await toFile([{ name: "x", table }], exportDefaults);
    expect(cut).toBe(0);
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect([...bytes.slice(0, 5)]).toEqual([0xef, 0xbb, 0xbf, 78, 97]);
  });
  it("writes long tables in portions without losing a row", () => {
    const long = tableOf(["N"], Array.from({ length: 45_001 }, (_, index) => [String(index)]));
    const lines = toText(long, ",", false).join("").split("\r\n");
    expect(lines).toHaveLength(45_002);
    expect(lines[20_001]).toBe("20000");
    expect(JSON.parse(toJson(long, true).join(""))).toHaveLength(45_001);
  });
  it("writes JSON with numbers where they are numbers", () => {
    const text = toJson(tableOf(["N", "ZIP", 'A "b"'], [["1.50", "02134", "x"], ["", "10115", "7"]]), true).join("");
    expect(JSON.parse(text)).toEqual([{ N: 1.5, ZIP: "02134", 'A "b"': "x" }, { N: "", ZIP: "10115", 'A "b"': 7 }]);
    expect(JSON.parse(toJson(tableOf(["A"], []), true).join(""))).toEqual([]);
  });
  it("counts the texts that a workbook cannot hold whole", async () => {
    const long = "x".repeat(40_000);
    const { bytes, cut } = await toBook([{ name: "x", table: tableOf(["A", "B"], [[long, "1"], ["short", long]]) }], true);
    expect(cut).toBe(2);
    const { table: back } = await readTable(await openSource("x.xlsx", bytes), "x", {}, String);
    expect(back.cells[0].map((text) => text.length)).toEqual([32_767, 5]);
  });
  it("writes a column of days as days that Excel can sort and add to", async () => {
    // 45,943 is the 13th of October 2025 in Excel: 2025-01-01 is 45,658, and 285 days follow.
    expect([excelDay("2025-01-01"), excelDay("2025-10-13"), excelDay("1900-03-01"), excelDay("1900-02-28"), excelDay("2025-02-30"), excelDay("13/10/2025"), excelDay("")]).toEqual([45_658, 45_943, 61, null, null, null, null]);
    const days = tableOf(["Paid", "Due", "Born", "Nothing"], [["2025-10-13", "2025-10-13", "1899-12-31", ""], ["", "soon", "2001-02-03", ""]]);
    const { bytes } = await toBook([{ name: "x", table: days }], true);
    const XLSX = await import("xlsx");
    const sheet = XLSX.read(bytes, { type: "array" }).Sheets.x;
    expect([sheet.A2, sheet.B2, sheet.C3].map(({ t, v }) => [t, v])).toEqual([["n", 45_943], ["s", "2025-10-13"], ["s", "2001-02-03"]]);
    expect(sheet.A2.w).toBe("2025-10-13");
    // Read again, the text is the same as before, and without the option all of it stays text.
    const { table: back } = await readTable(await openSource("x.xlsx", bytes), "x", {}, String);
    expect(back.cells.slice(0, 3)).toEqual(days.cells.slice(0, 3));
    const plain = XLSX.read((await toBook([{ name: "x", table: days }], false)).bytes, { type: "array" }).Sheets.x;
    expect(plain.A2.t).toBe("s");
  });
  it("does not write a workbook that Excel cannot open", async () => {
    const size = bookRows + 1;
    const huge: Table = { columns: [{ id: "c0", name: "A" }], cells: [new Array<string>(size).fill("1")], rows: new Array<number>(size).fill(0) };
    const wide = tableOf(Array.from({ length: 16_385 }, (_, index) => String(index)), []);
    for (const one of [huge, wide]) await expect(toBook([{ name: "x", table: one }], true)).rejects.toMatchObject({ problem: "tooLarge" });
  });
  it("keeps a pasted table in its cells", () => {
    expect(toClipboard(table)).toBe('Name\tNote, long\nAda\tsaid "hi"\nBob;\t" two\nlines"\n\tx');
    expect(fromClipboard(toClipboard(table))).toEqual([["Name", "Note, long"], ["Ada", 'said "hi"'], ["Bob;", " two\nlines"], ["", "x"]]);
  });
  it.each<[string, string[][]]>([
    ["", [[""]]],
    ["a", [["a"]]],
    ["a\tb\r\nc\t\r\n", [["a", "b"], ["c", ""]]],
    ["a\n\nb", [["a"], [""], ["b"]]],
    ['"x\ty"\t"he said ""no"""', [["x\ty", 'he said "no"']]],
    ['5" pipe\t"open', [['5" pipe', '"open']]],
    ['"a" b\tc', [['"a" b', "c"]]],
  ])("reads what other programs have copied: %j", (text, rows) => {
    expect(fromClipboard(text)).toEqual(rows);
  });
  it.each<[string, string | null]>([
    ["", null],
    ["one word", null],
    ["a\tb\n", null],
    // One cell with two lines
    ['"a\nb"', null],
    ["a\n\n \n", null],
    ['Name\tNote\r\nAda\t"a, b"\r\n\t\r\nBo\t"x\ny"\r\n', 'Name,Note\r\nAda,"a, b"\r\n,\r\nBo,"x\ny"'],
    ["Name;Note\nAda;1,5\n", "Name;Note\nAda;1,5\n"],
    ["ada@example.org\nbo@example.org", "ada@example.org\nbo@example.org"],
  ])("makes a file out of copied cells: %j", async (text, content) => {
    const file = fileFromClipboard(text, "Pasted");
    expect(file && (await file.text())).toBe(content);
    if (file) expect(file.name).toBe("Pasted.csv");
  });
  it("finds good names", () => {
    expect(endingFor({ kind: "csv", separator: "\t" })).toBe("tsv");
    expect(endingFor({ kind: "csv", separator: ";" })).toBe("csv");
    expect(sheetName("a/b:c", "Sheet1")).toBe("a b c");
    expect(sheetName("[]", "Sheet1")).toBe("Sheet1");
  });
});
