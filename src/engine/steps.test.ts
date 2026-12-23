import { describe, expect, it } from "vitest";
import { numberDefaults } from "./numbers";
import { phoneDefaults } from "./phones";
import { type Job, run, wash } from "./steps";
import { rowsOf, type Table, tableOf } from "./table";

const table = (text: string): Table => {
  const [names, ...rows] = text
    .trim()
    .split("\n")
    .map((line) => line.split("|"));
  return tableOf(names, rows);
};
const apply = (from: Table, job: Job) => run(from, { id: "s", ...job });
const all = { columns: "all" } as const;
const spaces: Job = { kind: "spaces", ...all, repeated: true, breaks: false, invisible: true };

describe("cells", () => {
  it("copies only the columns it changes", () => {
    const before = table("Name|Town\n Ada |Leeds\nBob|York");
    const done = apply(before, spaces);
    expect(done).toMatchObject({ changed: 1, unit: "cells" });
    expect(rowsOf(done.table)).toEqual([["Ada", "Leeds"], ["Bob", "York"]]);
    expect(done.table.cells[1]).toBe(before.cells[1]);
    expect(before.cells[0][0]).toBe(" Ada ");
    expect(apply(done.table, spaces).table).toBe(done.table);
  });
  it("mends headings too when their letters are garbled", () => {
    const done = apply(tableOf(["StraÃŸe", "Town"], [["GarcÃ­a", "x"]]), { kind: "letters", ...all });
    expect(done.changed).toBe(2);
    expect(done.table.columns.map(({ name }) => name)).toEqual(["Straße", "Town"]);
    expect(done.table.cells[0]).toEqual(["García"]);
  });
  it("empties cells that only say they are empty", () => {
    const done = apply(table("A|B\nN/A|-\nnull|0\n n/a |No"), { kind: "fillers", ...all, words: ["n/a", "-", "null"] });
    expect(rowsOf(done.table)).toEqual([["", ""], ["", "0"], ["", "No"]]);
  });
  it("does not take a name for a word for nothing", () => {
    const from = tableOf(["Name"], [["Null"], ["NULL"], ["null"], ["Nan"], ["NaN"], ["Nil"], ["N/A"], ["N/A\u200b"]]);
    const fillers = (words: string[]) => apply(from, { kind: "fillers", ...all, words }).table.cells[0];
    expect(fillers(["null", "nan", "nil", "n/a"])).toEqual(["Null", "", "", "Nan", "", "Nil", "", ""]);
    // Unless somebody has written it in the list like that.
    expect(fillers(["Null"])).toEqual(["", "", "", "Nan", "NaN", "Nil", "N/A", "N/A\u200b"]);
  });
  it("keeps the zone and the fraction of a time, and the century of a birthday", () => {
    const dates = (text: string) => apply(table(text), { kind: "dates", columns: ["c0"], order: "auto", format: "iso", language: "en", keepTime: true }).table.cells[0];
    expect(dates("At\n2026-03-04T10:00:00Z\n2026-03-04T10:00:00.123+05:00\n4 Mar 2026 9:05")).toEqual(["2026-03-04 10:00:00Z", "2026-03-04 10:00:00.123+05:00", "2026-03-04 09:05"]);
    expect(dates("Born\n13/05/45\n3 March 1961\n2/28/38\n9 June 1978")).toEqual(["1945-05-13", "1961-03-03", "1938-02-28", "1978-06-09"]);
    expect(dates("Day\n12.31.2025\n01.02.2026")).toEqual(["2025-12-31", "2026-01-02"]);
  });
  it("asks for the century of a year that nothing shows", () => {
    const from = table("Born\n13/05/45\n2024-02-03");
    const job: Job = { kind: "dates", columns: ["c0"], order: "auto", format: "iso", language: "en", keepTime: true };
    expect(apply(from, job)).toMatchObject({ changed: 0, doubtful: 1 });
    expect(apply(from, { ...job, century: "1900" }).table.cells[0]).toEqual(["1945-05-13", "2024-02-03"]);
    expect(apply(from, { ...job, century: "2000" }).table.cells[0]).toEqual(["2045-05-13", "2024-02-03"]);
  });
  it("finds and replaces plain text, whole cells and patterns", () => {
    const from = tableOf(["A"], [["a.b a.b"], ["A.B"], [""], ["$1"]]);
    const replace = (more: Partial<Extract<Job, { kind: "replace" }>>) => apply(from, { kind: "replace", ...all, find: "", replace: "", matchCase: false, wholeCell: false, pattern: false, ...more });
    expect(replace({ find: "a.b", replace: "$&" }).table.cells[0]).toEqual(["$& $&", "$&", "", "$1"]);
    expect(replace({ find: "a.b", replace: "x", matchCase: true, wholeCell: true })).toMatchObject({ changed: 0 });
    expect(replace({ find: "(\\w)\\.(\\w)", replace: "$2-$1", pattern: true }).table.cells[0]).toEqual(["b-a b-a", "B-A", "", "$1"]);
    expect(replace({ find: "", replace: "none", wholeCell: true }).table.cells[0][2]).toBe("none");
    expect(replace({ find: "" })).toMatchObject({ changed: 0, problem: "nothingToFind" });
    expect(replace({ find: "(", pattern: true })).toMatchObject({ problem: "badPattern" });
    expect(replace({ find: "a\\-b", pattern: true })).toMatchObject({ changed: 0 });
  });
  it("leaves dates alone that can be read in two ways until somebody decides", () => {
    const from = table("Day|Other\n03/04/2026|x\n2026-05-06|x\n4 Mar 2026|x");
    const job: Job = { kind: "dates", columns: ["c0"], order: "auto", format: "iso", language: "en", keepTime: true };
    expect(apply(from, job)).toMatchObject({ changed: 1, doubtful: 1 });
    expect(apply(from, { ...job, order: "month" }).table.cells[0]).toEqual(["2026-03-04", "2026-05-06", "2026-03-04"]);
    // A clear date in the same column decides.
    expect(apply(table("Day\n03/04/2026\n25/04/2026"), job).table.cells[0]).toEqual(["2026-04-03", "2026-04-25"]);
  });
  it("counts numbers it cannot read", () => {
    const done = apply(table("Sum\n1,234.50\ntwo\n7\n1,200"), { kind: "numbers", columns: ["c0"], ...numberDefaults });
    expect(done.table.cells[0]).toEqual(["1234.50", "two", "7", "1200"]);
    expect(done).toMatchObject({ changed: 2, unread: 1, doubtful: 0 });
  });
  it("writes phone numbers in one shape and leaves the rest", () => {
    const done = apply(table("Phone\n(212) 555-0143\nn/a\n212.555.0144"), { kind: "phones", columns: ["c0"], ...phoneDefaults, home: "1" });
    expect(done.table.cells[0]).toEqual(["+12125550143", "n/a", "+12125550144"]);
    expect(done).toMatchObject({ changed: 2, unread: 1 });
  });
  it("fills empty cells from above, below or with a text", () => {
    const from = tableOf(["A", "B"], [["", "x"], ["1", ""], ["", ""], ["", "y"]]);
    expect(apply(from, { kind: "fill", columns: ["c0"], from: "above", text: "" }).table.cells[0]).toEqual(["", "1", "", "1"]);
    expect(apply(from, { kind: "fill", columns: ["c0"], from: "below", text: "" }).table.cells[0]).toEqual(["1", "1", "", ""]);
    expect(apply(from, { kind: "fill", columns: ["c1"], from: "text", text: "none" }).table.cells[1]).toEqual(["x", "none", "none", "y"]);
  });
  it("finds hand edits by the row in the file, wherever it is now", () => {
    const from = table("Name\nBob\nAda\nCy");
    const sorted = apply(from, { kind: "sort", by: [{ column: "c0", down: false }] }).table;
    const done = apply(sorted, { kind: "edit", cells: [{ row: 0, column: "c0", value: "Bea" }, { row: 9, column: "c0", value: "x" }] });
    expect(done.table.cells[0]).toEqual(["Ada", "Bea", "Cy"]);
    expect(done.changed).toBe(1);
  });
});

describe("rows", () => {
  it("drops blank rows, whatever invisible characters they hold", () => {
    const done = apply(tableOf(["A", "B"], [["1", ""], [" ", "\u00a0"], ["", "\u200b"], ["2", "3"]]), { kind: "blankRows" });
    expect(done).toMatchObject({ changed: 2, unit: "rows" });
    expect([...(done.gone ?? [])]).toEqual([0, 1, 1, 0]);
    expect(done.table.rows).toEqual([0, 3]);
  });
  it("drops doubles and keeps the first, the last or the fullest", () => {
    const from = tableOf(["Mail", "Name", "Town"], [["a@x.org", "Ada", ""], ["A@x.org ", "Ada", "Leeds"], ["b@x.org", "", ""], ["", "Cy", ""], ["", "Di", ""], ["a@x.org", "", ""]]);
    const doubles = (more: Partial<Extract<Job, { kind: "doubles" }>>) => apply(from, { kind: "doubles", columns: ["c0"], ignoreCase: true, ignoreSpaces: true, keep: "first", ...more });
    expect(doubles({}).table.rows).toEqual([0, 2, 3, 4]);
    expect(doubles({ keep: "last" }).table.rows).toEqual([2, 3, 4, 5]);
    expect(doubles({ keep: "fullest" }).table.rows).toEqual([1, 2, 3, 4]);
    expect(doubles({ ignoreCase: false }).table.rows).toEqual([0, 1, 2, 3, 4]);
    expect(doubles({ ignoreSpaces: false }).table.rows).toEqual([0, 1, 2, 3, 4]);
    expect(doubles({ columns: ["gone"] })).toMatchObject({ changed: 0, problem: "noColumn", missing: ["gone"] });
  });
  it("filters by value, text and number", () => {
    const from = table("Town|Sum\nLeeds|1,200\nYork|80\nleeds|n/a\n|5");
    const filter = (more: Partial<Extract<Job, { kind: "filter" }>>) => apply(from, { kind: "filter", column: "c0", test: "equals", value: "", values: [], matchCase: false, keep: true, ...more }).table.rows;
    expect(filter({ value: "leeds" })).toEqual([0, 2]);
    expect(filter({ value: "leeds", matchCase: true })).toEqual([2]);
    expect(filter({ value: "leeds", keep: false })).toEqual([1, 3]);
    expect(filter({ test: "inList", values: ["York", ""] })).toEqual([1, 3]);
    expect(filter({ column: "c1", test: "greaterThan", value: "79" })).toEqual([0, 1]);
    // 1,200 is more than 80, or a little more than one. Its row stays until somebody decides.
    expect(filter({ column: "c1", test: "lessThan", value: "80" })).toEqual([0, 3]);
    expect(filter({ test: "isEmpty" })).toEqual([3]);
    expect(filter({ test: "startsWith", value: "le" })).toEqual([0, 2]);
  });
  it("compares numbers the way the column writes them", () => {
    const german = table("Betrag\n999,50\n1.234\n2.500\n12,5\n1.000.000\nzehn\n");
    const filter = (test: "greaterThan" | "lessThan", value: string, from = german, keep = true) => apply(from, { kind: "filter", column: "c0", test, value, values: [], matchCase: false, keep });
    expect(filter("greaterThan", "1000").table.cells[0]).toEqual(["1.234", "2.500", "1.000.000"]);
    // Whoever writes 1.234 for more than a thousand also types 1.000 for a thousand.
    expect(filter("greaterThan", "1.000").table.cells[0]).toEqual(["1.234", "2.500", "1.000.000"]);
    expect(filter("lessThan", "1.000,5").table.cells[0]).toEqual(["999,50", "12,5"]);
    expect(filter("lessThan", "1000")).toMatchObject({ changed: 4, doubtful: 0, unread: 1 });
    // Without a clear number in the column, 1.234 lies on both sides of 900 but not of 2000.
    const open = table("Sum\n1.234\n950\n12");
    expect(filter("greaterThan", "900", open)).toMatchObject({ changed: 1, doubtful: 1 });
    expect(filter("greaterThan", "900", open).table.cells[0]).toEqual(["1.234", "950"]);
    expect(filter("greaterThan", "900", open, false).table.cells[0]).toEqual(["1.234", "12"]);
    expect(filter("greaterThan", "2000", open)).toMatchObject({ changed: 3, doubtful: 0 });
    expect(filter("greaterThan", "many")).toMatchObject({ changed: 0, problem: "nothingToFind" });
  });
  it("filters by day, and lets rows stay whose date nobody can be sure about", () => {
    const from = table("Day\n2026-03-01\n03/04/2026\n12 March 2026\n05/01/2026\nsoon\n");
    const filter = (test: "notBefore" | "before", value: string, keep = true, all = from) => apply(all, { kind: "filter", column: "c0", test, value, values: [], matchCase: false, keep });
    const late = filter("notBefore", "2026-03-10");
    // 03/04 is the 4th of March or the 3rd of April, and 05/01 the 1st of May or the 5th of January.
    expect(late.table.rows).toEqual([1, 2, 3]);
    expect(late).toMatchObject({ changed: 2, doubtful: 2, unread: 1 });
    expect([...(late.left?.get("c0")?.doubtful.keys() ?? [])]).toEqual(["03/04/2026", "05/01/2026"]);
    // Both days it can stand for, so that somebody can choose.
    expect(late.left?.get("c0")?.days?.get("03/04/2026")?.map(({ month, day }) => [day, month])).toEqual([[3, 4], [4, 3]]);
    expect(filter("notBefore", "2026-03-10", false).table.rows).toEqual([0, 1, 3, 4]);
    // From the 1st of June on neither of them is in doubt.
    expect(filter("before", "2026-06-01")).toMatchObject({ changed: 1, doubtful: 0 });
    // One date that only has one reading settles all the others.
    const clear = table("Day\n03/04/2026\n13/01/2026\n05/01/2026");
    expect(filter("notBefore", "2026-03-10", true, clear)).toMatchObject({ doubtful: 0, changed: 2 });
    expect(filter("notBefore", "2026-03-10", true, clear).table.rows).toEqual([0]);
    expect(filter("before", "some day")).toMatchObject({ changed: 0, problem: "nothingToFind" });
  });
  it("sorts numbers before texts and leaves empty cells last", () => {
    const from = tableOf(["A"], [["item 10"], ["1,200"], [""], ["80"], ["item 2"], ["Zoë"], ["zoe"]]);
    const sort = (down: boolean) => apply(from, { kind: "sort", by: [{ column: "c0", down }] }).table.cells[0];
    expect(sort(false)).toEqual(["80", "1,200", "item 2", "item 10", "Zoë", "zoe", ""]);
    expect(sort(true)).toEqual(["Zoë", "zoe", "item 10", "item 2", "1,200", "80", ""]);
  });
  it("sorts numbers the way the column writes them", () => {
    const sort = (text: string) => apply(table(text), { kind: "sort", by: [{ column: "c0", down: false }] });
    expect(sort("Betrag\n999,50\n1.234\n2.500\n12,5\n1.000.000").table.cells[0]).toEqual(["12,5", "999,50", "1.234", "2.500", "1.000.000"]);
    expect(sort("Sum\n999.50\n1,234\n2.500\n12.5").table.cells[0]).toEqual(["2.500", "12.5", "999.50", "1,234"]);
  });
  it("names the values whose place it had to guess", () => {
    const sort = (text: string) => apply(table(text), { kind: "sort", by: [{ column: "c0", down: false }] });
    const dates = sort("Day\n03/04/2026\n2026-01-02\n4 May 2026");
    expect(dates).toMatchObject({ doubtful: 1 });
    expect([...(dates.left?.get("c0")?.doubtful ?? [])]).toEqual([["03/04/2026", 1]]);
    expect(sort("Day\n03/04/2026\n2026-01-02\n25/05/2026")).toMatchObject({ doubtful: 0 });
    expect(sort("Sum\n1.234\n900\n1.234")).toMatchObject({ doubtful: 2 });
    // A section number between headings is nobody's sum.
    expect(sort("Part\n1.234\nIntro\nEnd\nNotes")).toMatchObject({ doubtful: 0 });
  });
  it("sorts by the time of day in every zone", () => {
    const from = table("At\n2026-03-04T10:00:00Z\n2026-03-04T10:00:00+05:00\n2026-03-04T09:59:59.5Z");
    expect(apply(from, { kind: "sort", by: [{ column: "c0", down: false }] }).table.rows).toEqual([1, 2, 0]);
  });
  it("sorts dates by day and by more than one column", () => {
    const from = table("Town|Day\nYork|3 Mar 2026\nLeeds|2026-01-02\nYork|01/02/2025");
    expect(apply(from, { kind: "sort", by: [{ column: "c1", down: false }] }).table.rows).toEqual([2, 1, 0]);
    expect(apply(from, { kind: "sort", by: [{ column: "c0", down: true }, { column: "c1", down: false }] }).table.rows).toEqual([2, 0, 1]);
  });
});

describe("columns", () => {
  const from = table("Name|Town|Zip|Empty\nAda Lovelace|Leeds|LS1|\nCher|York|YO1|");
  const names = (done: { table: Table }) => done.table.columns.map(({ name }) => name);
  it("drops blank columns but never all of them", () => {
    expect(names(apply(from, { kind: "blankColumns" }))).toEqual(["Name", "Town", "Zip"]);
    expect(apply(tableOf(["A"], [[""]]), { kind: "blankColumns" })).toMatchObject({ changed: 0, problem: "lastColumn" });
    expect(apply(tableOf(["A", "B"], [["", "1"]]), { kind: "drop", columns: ["c0", "c1"] })).toMatchObject({ changed: 0, problem: "lastColumn" });
  });
  it("splits a column at the first, the last or every separator and loses nothing", () => {
    const split = (value: string, more: Partial<Extract<Job, { kind: "split" }>>) => {
      const done = apply(tableOf(["N", "T"], [[value, "x"]]), { kind: "split", column: "c0", by: " ", at: "every", names: ["A", "B"], keep: false, ...more });
      return done.table.cells.slice(0, -1).map((column) => column[0]);
    };
    expect(split("Ada King Lovelace", {})).toEqual(["Ada", "King Lovelace"]);
    expect(split("Ada King Lovelace", { at: "last" })).toEqual(["Ada King", "Lovelace"]);
    expect(split("Ada  King Lovelace", { names: ["A", "B", "C"] })).toEqual(["Ada", "King", "Lovelace"]);
    expect(split("Cher", {})).toEqual(["Cher", ""]);
    expect(split("LS1, Leeds", { by: ",", keep: true })).toEqual(["LS1, Leeds", "LS1", "Leeds"]);
  });
  it("joins columns without leaving stray separators", () => {
    const done = apply(from, { kind: "join", columns: ["c1", "c3", "c0"], by: ", ", name: "Name", keep: false });
    expect(names(done)).toEqual(["Name", "Zip"]);
    expect(done.table.cells[0]).toEqual(["Leeds, Ada Lovelace", "York, Cher"]);
    const kept = apply(from, { kind: "join", columns: ["c0", "c1"], by: " ", name: "Name", keep: true });
    expect(names(kept)).toEqual(["Name", "Town", "Name (2)", "Zip", "Empty"]);
  });
  it("looks up columns from a second table", () => {
    const second = { id: "t", name: "regions.csv", key: "town", keys: ["leeds ", "Hull", "leeds"], columns: [{ name: "Region", values: ["West", "East", "again"] }] };
    const done = apply(from, { kind: "lookup", column: "c1", table: second, loose: true, otherwise: "?" });
    expect(names(done)).toEqual(["Name", "Town", "Region", "Zip", "Empty"]);
    expect(done.table.cells[2]).toEqual(["West", "?"]);
    expect(done).toMatchObject({ unread: 1, doubtful: 1 });
  });
  it("looks up spellings that somebody has matched", () => {
    const second = { id: "t", name: "regions.csv", key: "town", keys: ["Leeds", "York"], columns: [{ name: "Region", values: ["West", "North"] }] };
    const towns = table("Town\nLeeds\nLeads\nyorck\nHull");
    const job: Job = { kind: "lookup", column: "c0", table: second, loose: true, otherwise: "" };
    expect(apply(towns, job)).toMatchObject({ unread: 3 });
    const done = apply(towns, { ...job, pairs: [{ from: "Leads", to: "Leeds" }, { from: "Yorck", to: "york" }, { from: "Hull", to: "gone" }] });
    expect(done.table.cells[1]).toEqual(["West", "West", "North", ""]);
    expect(done).toMatchObject({ unread: 1 });
  });
  it("arranges, renames and moves", () => {
    const layout = apply(from, { kind: "layout", columns: [{ id: "c2", name: "Postcode" }, { id: "c0", name: "Town" }], dropped: ["c3"] });
    expect(names(layout)).toEqual(["Postcode", "Town", "Town (2)"]);
    expect(names(apply(from, { kind: "rename", column: "c0", name: "town" }))).toEqual(["town (2)", "Town", "Zip", "Empty"]);
    expect(names(apply(from, { kind: "move", column: "c0", to: 2 }))).toEqual(["Town", "Zip", "Name", "Empty"]);
    expect(apply(from, { kind: "move", column: "c0", to: 0 }).changed).toBe(0);
  });
});

describe("checks", () => {
  const from = tableOf(
    ["Mail", "Age", "State", "Day"],
    [
      ["ada@example.org", "36", "open", "2026-03-04"],
      ["ADA@example.org ", "n/a", "Open", "31/02/2026"],
      ["bob@", "", "closed ", "soon"],
      ["", "41", "lost", ""],
    ],
  );
  const check = (column: string, test: Extract<Job, { kind: "check" }>["test"], values: string[] = []) => apply(from, { kind: "check", columns: [column], test, values });
  const broken = (column: string, test: Extract<Job, { kind: "check" }>["test"], values?: string[]) => [...(check(column, test, values).left?.get(column)?.unread.keys() ?? [])];
  it("counts the cells that break a rule and changes nothing", () => {
    const done = check("c0", "filled");
    expect(done).toMatchObject({ changed: 0, unread: 1, unit: "cells" });
    expect(done.table).toBe(from);
  });
  it("knows six rules", () => {
    expect(broken("c0", "filled")).toEqual([""]);
    expect(broken("c0", "unique")).toEqual(["ada@example.org", "ADA@example.org "]);
    expect(broken("c0", "email")).toEqual(["bob@"]);
    expect(broken("c1", "number")).toEqual(["n/a"]);
    expect(broken("c2", "inList", ["open", " closed"])).toEqual(["Open", "lost"]);
    // February has no 31st day.
    expect(broken("c3", "date")).toEqual(["31/02/2026", "soon"]);
  });
  it("says when the column is not there", () => {
    expect(check("c9", "filled")).toMatchObject({ unread: 0, missing: ["c9"], problem: "noColumn" });
  });
});

describe("a whole wash", () => {
  it("skips steps that are switched off and never touches the first table", () => {
    const from = table("Name\n Ada \nAda\n");
    const { table: clean, outcomes } = wash(from, [
      { id: "1", off: true, kind: "case", ...all, mode: "upper", onlyFlat: false },
      { id: "2", ...spaces },
      { id: "3", kind: "doubles", ...all, ignoreCase: false, ignoreSpaces: false, keep: "first" },
    ]);
    expect(rowsOf(clean)).toEqual([["Ada"]]);
    expect(outcomes.map((one) => one?.changed ?? null)).toEqual([null, 1, 1]);
    expect(rowsOf(from)).toEqual([[" Ada "], ["Ada"]]);
  });
});
