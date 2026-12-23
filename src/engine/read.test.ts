import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { toBook } from "./export";
import { findCuts, findHeading, openSource, type Reading, readTable } from "./read";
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
    expect(findHeading([["2024", "2025"], ["1", "2"]])).toEqual({ line: 1, unsure: false });
  });
  it.each<[string, "record" | "heading" | "unsure"]>([
    ["1001,2026-01-03,0,0,\n1002,2026-01-04,12.5,0,x\n1003,2026-01-05,8,1,", "record"],
    ["Ann,12\nBob,15\nCid,9", "record"],
    ["ann@example.org\nbob@example.org", "record"],
    ["Ann,+44 20 7946 0101\nBob,+44 20 7946 0102", "record"],
    ["Ann,Leeds,open\nBob,York,open\nCid,Leeds,closed", "record"],
    ["1998,Ann\n2001,Bob\n1987,Cid", "record"],
    ["Name,Phone,Joined\nAnn,555-0101,2026-01-03", "heading"],
    ["Town,2024,2025\nLeeds,10,12\nYork,7,9", "heading"],
    ["Room,2026-01-01,2026-01-02\nA,3,4\nB,5,6", "heading"],
    ["Name,Town\nAnn,Leeds\nName,Town\nBob,York", "heading"],
    ["Name,Town\nAnn,Leeds\nBob,York", "heading"],
    ["Size,36,37,38\nRed,5,2,0\nBlue,1,0,4", "unsure"],
    ["Ann,unknown,2026-01-03\nBob,12,2026-01-04\nCid,15,2026-01-05", "unsure"],
    ["Ann,Leeds\nBob,York\nCid,Leeds", "unsure"],
  ])("tells whether the first line of %j is one of the records", (text, looks) => {
    expect(findHeading(text.split("\n").map((line) => line.split(",")))).toEqual({ line: looks === "record" ? 0 : 1, unsure: looks === "unsure" });
  });
  it("says what it did with the headings and with cells that have none", async () => {
    const found = async (text: string) => (await read("a.csv", text)).found;
    const quiet = { above: 0, doubled: 0, unnamed: 0, astray: { rows: 0, line: 0 }, unsure: false };
    expect(await found("Name,Town\nAnn,Leeds\n")).toMatchObject(quiet);
    expect(await found("Name,Name,,Total\nA,B,C,1\nD,E,F,2\n")).toMatchObject({ ...quiet, doubled: 1, unnamed: 1 });
    expect(await found("Sales 2026,,\n,,\nName,Month,Total\nA,Jan,1\nB,Feb,2\n")).toMatchObject({ ...quiet, heading: 3, above: 1 });
    // "3, Low Road" without its quotes makes one cell more. The cell before it goes over two lines.
    const shifted = await read("a.csv", 'Name,Address,Town\nAnn,"12 High Street\nFlat 2",Leeds\nBob,3, Low Road,York\nCid,9 Mill Lane,Hull\n');
    expect(shifted.names).toEqual(["Name", "Address", "Town", "Column 4"]);
    expect(shifted.found).toMatchObject({ ...quiet, astray: { rows: 1, line: 4 } });
    // Every row has a fourth cell, so it is a column that nobody has named.
    expect(await found("Name,Town\nAnn,Leeds,1\nBob,York,2\n")).toMatchObject({ ...quiet, unnamed: 1 });
  });
  it("reads a file the old way when work from that time counts its rows", async () => {
    expect((await read("a.csv", "1001,2026-01-03,0\n1002,2026-01-04,12.5\n", { old: true })).rows).toEqual([["1002", "2026-01-04", "12.5"]]);
    expect((await read("a.csv", "ann@example.org\nbob@example.org\n", { old: true })).rows).toHaveLength(2);
    expect((await read("fixed.txt", "ID    Name        Town\n1     Ann Lee     Leeds\n2     Bob Marsh   York\n", { old: true })).names).toEqual(["ID Name Town"]);
  });
  it("reads columns with fixed widths", async () => {
    const text = "ID    Name        Town      Fee\n1     Ann Lee     Leeds   12.50\n2     Bob Marsh   York     9.00\n13    Cid Moe     Hull   100.00\n";
    const { names, rows, found } = await read("fixed.txt", text);
    expect(names).toEqual(["ID", "Name", "Town", "Fee"]);
    expect(rows).toEqual([["1", "Ann Lee", "Leeds", "12.50"], ["2", "Bob Marsh", "York", "9.00"], ["13", "Cid Moe", "Hull", "100.00"]]);
    expect(found).toMatchObject({ separator: "fixed", cuts: [0, 6, 18, 25], heading: 1, astray: { rows: 0, line: 0 } });
    // The town of the last line is too long for its column.
    const own = await read("fixed.txt", "1  Leeds12\n2  York  9\n3  Kingston7\n", { separator: "fixed", cuts: [0, 3, 8], heading: 0 });
    expect(own.rows).toEqual([["1", "Leeds", "12"], ["2", "York", "9"], ["3", "Kings", "ton7"]]);
    expect(own.found.astray).toEqual({ rows: 2, line: 1 });
  });
  it("does not cut texts that only have spaces in them", async () => {
    expect(findCuts(["Ann Lee", "Bob Fox", "Cid Moe"])).toEqual([0]);
    expect(findCuts(["Members of the society", "", "ID  Name", "1   Ann", "2   Bob"])).toEqual([0, 4]);
    // "Ada Byron" leaves one space only. The gap in "First name" is none: nothing begins behind it in the other lines.
    expect(findCuts(["Name      Town", "Ada Byron Leeds", "Bo Li     York", "Cy Ames   Hull"])).toEqual([0, 10]);
    expect(findCuts(["First name  Town", "Ann         Leeds", "Bob         York", "Cid         Hull"])).toEqual([0, 12]);
    expect((await read("a.txt", "Name  ,Town\nAnn   ,Leeds\nBob   ,York\n")).found).toMatchObject({ separator: ",", cuts: [] });
    expect((await read("a.txt", "Name\nAnn Lee\nBob Fox\n")).rows).toEqual([["Ann Lee"], ["Bob Fox"]]);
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
  it("writes days so that they can be read in one way only", async () => {
    // 46115 is the 3rd of April 2026, and .4375 is half past ten.
    const patterns = ["dd/mm/yyyy", "dd.mm.yyyy", "d-mmm", "d. mmm yyyy", "d mmmm yyyy", "mmm yyyy", "dd.mm.yyyy hh:mm", "m/d/yy h:mm", "yyyy-mm-dd hh:mm:ss", "h:mm", "dd/mm/yy", "hh.mm"];
    const values = [46115, 46115, 46115, 46115, 46115, 46113, 46115.4375, 46115.4375, 46115.4375, 0.4375, 46115.4375, 0.4375];
    const file = book([patterns.map((_, place) => `H${place}`), values], (sheet) => {
      patterns.forEach((pattern, place) => {
        sheet[`${String.fromCharCode(65 + place)}2`].z = pattern;
      });
    });
    expect((await read("a.xlsx", file)).rows).toEqual([
      ["2026-04-03", "2026-04-03", "2026-04-03", "2026-04-03", "3 April 2026", "Apr 2026", "2026-04-03 10:30", "2026-04-03 10:30", "2026-04-03 10:30:00", "10:30", "2026-04-03 10:30", "10:30"],
    ]);
    // Work that was kept by an older version finds what it knows.
    expect((await read("a.xlsx", file, { old: true })).rows[0].slice(0, 3)).toEqual(["03/04/2026", "46115", "3-Apr"]);
  });
  it("does not take the comma between thousands for a part of the number", async () => {
    const file = book([["Euro", "Account", "Thousands", "Science", "Half"], [1234, -1234.5, 1234567, 123456, 1.5]], (sheet) => {
      ['#,##0 "€"', "_-* #,##0.00 €_-;-* #,##0.00 €_-", "#,##0,", "0.00E+00", "# ?/?"].forEach((pattern, place) => {
        sheet[`${"ABCDE"[place]}2`].z = pattern;
      });
    });
    expect((await read("a.xlsx", file)).rows).toEqual([["1234 €", "-1234.50 €", "1234567", "123456", "1.5"]]);
  });
  it("shows a formula that has no result yet, and names hidden worksheets", async () => {
    const sheet = XLSX.utils.aoa_to_sheet([["A", "Sum"], [1, null], [2, 5]]);
    sheet.B2 = { t: "n", f: "A2+A3" };
    const file = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(file, XLSX.utils.aoa_to_sheet([["Old"], ["x"]]), "Backup");
    XLSX.utils.book_append_sheet(file, sheet, "Data");
    file.Workbook = { Sheets: [{ Hidden: 1 }, { Hidden: 0 }] };
    const source = await openSource("a.xlsx", new Uint8Array(XLSX.write(file, { type: "array", bookType: "xlsx" }) as ArrayBuffer));
    expect(source).toMatchObject({ sheets: ["Data", "Backup"], hidden: ["Backup"] });
    const { table, found } = await readTable(source, "Data", {}, String);
    expect(rowsOf(table)).toEqual([["1", "=A2+A3"], ["2", "5"]]);
    expect(found).toMatchObject({ formulas: 1 });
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
