import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { toBook } from "./export";
import { findHeading, openSource, type Reading, readTable } from "./read";
import { rowsOf, tableOf } from "./table";

const bytesOf = (text: string) => new TextEncoder().encode(text);
const read = async (name: string, content: string | Uint8Array, reading: Reading = {}, language = "en") => {
  const source = await openSource(name, typeof content === "string" ? bytesOf(content) : content);
  const { table, found } = await readTable(source, source.kind === "book" ? source.sheets[0] : "", reading, (place) => `Column ${place}`, language);
  return { names: table.columns.map(({ name }) => name), rows: rowsOf(table), found };
};

describe("text files", () => {
  it("keeps every cell as it stands", async () => {
    expect(await read("a.csv", 'ID,Name,Note\n00042,"Ada, Countess","said ""hello""\ntwice"\n1.10,Bob,\n')).toMatchObject({
      names: ["ID", "Name", "Note"],
      rows: [["00042", "Ada, Countess", 'said "hello"\ntwice'], ["1.10", "Bob", ""]],
      found: { encoding: "utf-8", separator: ",", heading: 1, openQuote: 0 },
    });
  });
  it.each([[";", "a;b;c\n1,5;2;3\n"], ["\t", "a\tb\tc\n1,5\t2\t3\n"], ["|", "a|b|c\n1,5|2|3\n"], [";", "sep=;\na;b;c\n1,5;2;3"]])("finds the separator %j", async (separator, text) => {
    expect(await read("a.csv", text)).toMatchObject({ names: ["a", "b", "c"], rows: [["1,5", "2", "3"]], found: { separator } });
  });
  it("reads lines as they are when asked", async () => {
    expect((await read("names.txt", "Name\nBlume, Otto\nMoss, Ada", { separator: "" })).rows).toEqual([["Blume, Otto"], ["Moss, Ada"]]);
  });
  it("copes with mixed line ends, blank lines and separators too many", async () => {
    expect(await read("a.csv", "\r\nA,B,\r\n1,2,\n,,\r3,4,\r\n\r\n")).toMatchObject({ names: ["A", "B"], rows: [["1", "2"], ["", ""], ["3", "4"]], found: { heading: 2 } });
  });
  it("names columns that have no heading and headings that stand there twice", async () => {
    expect((await read("a.csv", "Town,,town\n1,2,3,4\n")).names).toEqual(["Town", "Column 2", "town (2)", "Column 4"]);
  });
  it("passes over a title above the table", async () => {
    expect(await read("a.csv", "Members of the society,,\nas of March,,\nName,Town,Dues\nAda,Leeds,12\nBob,York,12\n")).toMatchObject({ names: ["Name", "Town", "Dues"], rows: [["Ada", "Leeds", "12"], ["Bob", "York", "12"]], found: { heading: 3 } });
  });
  it("sees when there are no headings, and lets you say so", async () => {
    expect(await read("a.csv", "Ada,ada@example.org\nBob,bob@example.org\n")).toMatchObject({ names: ["Column 1", "Column 2"], found: { heading: 0 } });
    expect((await read("a.csv", "1,2\n3,4\n", { heading: 0 })).rows).toEqual([["1", "2"], ["3", "4"]]);
    expect(findHeading([["2024", "2025"], ["1", "2"]])).toBe(1);
  });
  it("finds out how the letters were saved", async () => {
    const latin = Uint8Array.from("Town;Fee\nZürich;5\n", (letter) => letter.charCodeAt(0));
    expect(await read("a.csv", latin)).toMatchObject({ rows: [["Zürich", "5"]], found: { encoding: "windows-1252" } });
    const cyrillic = Uint8Array.from([0xc3, 0xee, 0xf0, 0xee, 0xe4, 10, 0xca, 0xe8, 0xe5, 0xe2]);
    expect((await read("a.csv", cyrillic, {}, "ru")).rows).toEqual([["Киев"]]);
    expect((await read("a.csv", cyrillic, { encoding: "windows-1251" })).names).toEqual(["Город"]);
    const wide = (mark: number[]) => Uint8Array.from([...mark, ...[..."Town\tFee\nLeeds\t5"].flatMap((letter) => [letter.charCodeAt(0), 0])]);
    expect((await read("a.txt", wide([0xff, 0xfe]))).rows).toEqual([["Leeds", "5"]]);
    expect((await read("a.txt", wide([]))).found).toMatchObject({ encoding: "utf-16le", separator: "\t" });
  });
  it("says from where on a quotation mark is never closed", async () => {
    expect((await read("a.csv", 'A,B\n1,2\n3,"4\n5,6\n')).found.openQuote).toBe(3);
    // The line in the file, even when a cell before it goes over several lines.
    expect((await read("a.csv", 'sep=,\nA,B\n1,"2\n\n2"\n3,"4\n5,6\n')).found.openQuote).toBe(6);
  });
});

describe("files that cannot be opened", () => {
  const zeros = new Uint8Array(64);
  it.each<[string, string, string | Uint8Array]>([
    ["type", "photo.png", "x"],
    ["empty", "a.csv", ""],
    ["empty", "a.csv", " \n \n"],
    ["binary", "a.csv", zeros],
    ["notBook", "a.xlsx", "Name,Town"],
    ["damaged", "a.xlsx", Uint8Array.from([0x50, 0x4b, 3, 4, 1, 2, 3])],
  ])("%s: %s", async (problem, name, content) => {
    await expect(read(name, content)).rejects.toMatchObject({ problem });
  });
});

describe("workbooks", () => {
  const book = (rows: unknown[][], change?: (sheet: XLSX.WorkSheet) => void): Uint8Array => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    change?.(sheet);
    const file = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(file, XLSX.utils.aoa_to_sheet([]), "Empty");
    XLSX.utils.book_append_sheet(file, sheet, "Data");
    return new Uint8Array(XLSX.write(file, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
  };
  it("shows cells the way the sheet does, without losing digits", async () => {
    const file = book([["ZIP", "Price", "Exact", "Day", "Share", "Paid", "Money", "Big"], [2134, 1234.5, 1.23456, 46085, 0.45, true, 5, 12345678901234]], (sheet) => {
      sheet.A2.z = "00000";
      sheet.B2.z = "#,##0.00";
      sheet.C2.z = "0.00";
      sheet.D2.z = "m/d/yy";
      sheet.E2.z = "0%";
      sheet.G2.z = '"$"#,##0.00';
    });
    expect((await read("a.xlsx", file)).rows).toEqual([["02134", "1234.50", "1.23456", "2026-03-04", "45%", "TRUE", "$5.00", "12345678901234"]]);
  });
  it("keeps the digits that a format hides next to a sign", async () => {
    const file = book([["Share", "Rate", "Money", "Owed", "Named"], [0.125, 0.0725, 5.125, -1234.567, 5.125], [0.5, 0.07, 5, -2, 5]], (sheet) => {
      for (const row of [2, 3]) {
        sheet[`A${row}`].z = "0%";
        sheet[`B${row}`].z = "0.0%";
        sheet[`C${row}`].z = '"$"#,##0.00';
        sheet[`D${row}`].z = '#,##0.00_);(#,##0.00)';
        sheet[`E${row}`].z = '"Q1 "0.00';
      }
    });
    // A text with a number of its own stays the way the sheet shows it.
    expect((await read("a.xlsx", file)).rows).toEqual([["12.5%", "7.25%", "$5.125", "-1234.567", "Q1 5.13"], ["50%", "7.0%", "$5.00", "-2.00", "Q1 5.00"]]);
  });
  it("starts at the first worksheet that holds something, wherever the table stands in it", async () => {
    const file = book([[], [null, "Name", "Town"], [null, "Ada", "Leeds"], [], [null, "Bob", null]]);
    expect(await read("a.xlsx", file)).toMatchObject({ names: ["Name", "Town"], rows: [["Ada", "Leeds"], ["", ""], ["Bob", ""]] });
  });
  it("does not care about a wrong ending", async () => {
    expect((await read("a.csv", book([["A"], ["1"]]))).rows).toEqual([["1"]]);
  });
  it("reads back what the app writes", async () => {
    const table = tableOf(["ZIP", "Sum", "Phone"], [["02134", "12.50", "+12125550143"], ["", "-3", "12"]]);
    const { bytes: file, cut } = await toBook([{ name: "It's a [test]: of/names that go on and on", table }, { name: "Data", table }, { name: "data", table }], true);
    expect(cut).toBe(0);
    const { Sheets, SheetNames } = XLSX.read(file, { cellNF: true });
    expect(SheetNames).toEqual(["It's a  test   of names that go", "Data", "data (2)"]);
    expect(Sheets.Data.A2).toMatchObject({ t: "s", v: "02134" });
    expect(Sheets.Data.B2).toMatchObject({ t: "n", v: 12.5, w: "12.50" });
    expect(Sheets.Data.B3).toMatchObject({ t: "n", v: -3 });
    // One number with a plus, and the whole column stays text.
    expect(Sheets.Data.C3).toMatchObject({ t: "s", v: "12" });
    expect((await read("a.xlsx", file)).rows).toEqual([["02134", "12.50", "+12125550143"], ["", "-3", "12"]]);
  });
});
