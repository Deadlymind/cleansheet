import { describe, expect, it } from "vitest";
import { endingFor, exportDefaults, fromClipboard, sheetName, toClipboard, toFile, toJson, toText } from "./export";
import { tableOf } from "./table";

const table = tableOf(["Name", "Note, long"], [["Ada", 'said "hi"'], ["Bob;", " two\nlines"], ["", "x"]]);

describe("writing files", () => {
  it("quotes only what needs it", () => {
    expect(toText(table, ",", false).join("")).toBe('Name,"Note, long"\r\nAda,"said ""hi"""\r\nBob;," two\nlines"\r\n,x');
    expect(toText(table, ";", true).join("")).toBe('\ufeffName;Note, long\r\nAda;"said ""hi"""\r\n"Bob;";" two\nlines"\r\n;x');
    expect(toText(tableOf(["A|B"], [["1"], [""]]), "|", false).join("")).toBe('"A|B"\r\n1\r\n""');
  });
  it("starts with the mark that Excel looks for, exactly once", async () => {
    const bytes = new Uint8Array(await (await toFile([{ name: "x", table }], exportDefaults)).arrayBuffer());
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
  it("finds good names", () => {
    expect(endingFor({ kind: "csv", separator: "\t" })).toBe("tsv");
    expect(endingFor({ kind: "csv", separator: ";" })).toBe("csv");
    expect(sheetName("a/b:c", "Sheet1")).toBe("a b c");
    expect(sheetName("[]", "Sheet1")).toBe("Sheet1");
  });
});
