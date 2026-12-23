import { describe, expect, it } from "vitest";
import { dirtyTable } from "@/engine/dirt";
import { exportDefaults, toText } from "@/engine/export";
import { makeProgramme } from "@/engine/programme";
import { branchFiles, ordersBook, societyCsv } from "@/engine/sample";
import type { Job, Step } from "@/engine/steps";
import { rowsOf } from "@/engine/table";
import { Machine } from "./machine";
import type { Ask, Report } from "./types";

const start = async (text: string, name = "a.csv") => {
  const reports: Report[] = [];
  const machine = new Machine((report) => reports.push(report));
  const { sheets } = await machine.open({ slot: "main", name, file: new Blob([text]), language: "en", columnName: "Column {index}" });
  const ask = (more: Partial<Ask> = {}): Ask => ({ sheet: sheets[0], reading: {}, steps: [], trial: null, search: "", touched: false, ...more });
  const show = async (more: Partial<Ask> = {}) => {
    const shown = await machine.show(ask(more));
    if (!shown) throw new Error("stale");
    return { ...shown, list: machine.rows({ version: shown.version, from: 0, to: 1000 }) ?? [] };
  };
  return { machine, show, reports, sheet: sheets[0] };
};
const step = (id: string, job: Job): Step => ({ id, ...job });
const upper = step("u", { kind: "case", columns: ["c0"], mode: "upper", onlyFlat: false });
const spaces = step("s", { kind: "spaces", columns: "all", repeated: true, breaks: false, invisible: true });

describe("the machine", () => {
  it("runs the steps and says what each one did", async () => {
    const { show } = await start("Name,Town\n ada ,Leeds\nbob,York\n");
    const shown = await show({ steps: [spaces, { ...upper, off: true }, step("d", { kind: "drop", columns: ["c1"] })] });
    expect(shown.outcomes).toMatchObject([{ changed: 1, unit: "cells" }, null, { changed: 1, unit: "columns" }]);
    expect(shown.columns.map(({ name }) => name)).toEqual(["Name"]);
    expect(shown.list.map(({ cells }) => cells)).toEqual([["ada"], ["bob"]]);
    expect(shown).toMatchObject({ size: { rows: 2, columns: 1 }, opened: { rows: 2, columns: [{ id: "c0", name: "Name" }, { id: "c1", name: "Town" }] }, trial: null });
  });
  it("shows a trial next to what was there before", async () => {
    const { show } = await start("Name,Town\nada,Leeds\nBOB,York\nada,Leeds\n");
    const cells = await show({ trial: { step: upper, at: 0 } });
    expect(cells.trial).toMatchObject({ changed: 2 });
    expect(cells.list.map(({ cells: [name], was }) => [name, was?.[0]])).toEqual([["ADA", "ada"], ["BOB", undefined], ["ADA", "ada"]]);
    const rows = await show({ trial: { step: step("x", { kind: "doubles", columns: "all", ignoreCase: false, ignoreSpaces: false, keep: "first" }), at: 0 } });
    expect(rows.list.map(({ state }) => state)).toEqual([undefined, undefined, "gone"]);
    expect(rows.size.rows).toBe(3);
    expect(rows.trial).toMatchObject({ changed: 1, size: { before: 3, after: 2 } });
    const columns = await show({ trial: { step: step("y", { kind: "split", column: "c1", by: "e", at: "first", names: ["A", "B"], keep: false }), at: 0 } });
    expect(columns.columns.map(({ name, state }) => [name, state])).toEqual([["Name", undefined], ["Town", "gone"], ["A", "fresh"], ["B", "fresh"]]);
    expect(columns.list[0]).toMatchObject({ cells: ["ada", "", "L", "eds"], was: { 1: "Leeds" } });
    const renamed = await show({ trial: { step: step("z", { kind: "rename", column: "c0", name: "Member" }), at: 0 } });
    expect(renamed.columns[0]).toMatchObject({ name: "Member", was: "Name" });
  });
  it("can show only the rows a trial changes, and only rows with a word", async () => {
    const { show, machine } = await start("Name,Town\nada,Leeds\nBOB,York\ncy,Leeds\n");
    const touched = await show({ trial: { step: upper, at: 0 }, touched: true });
    expect(touched.list.map(({ id }) => id)).toEqual([0, 2]);
    const both = await show({ trial: { step: upper, at: 0 }, touched: true, search: "CY" });
    expect(both.list.map(({ id }) => id)).toEqual([2]);
    const found = await show({ search: "leeds" });
    expect(found).toMatchObject({ rows: 2, size: { rows: 3 } });
    expect(machine.ids({ from: 1, to: 9 })).toEqual([2]);
    expect(machine.copy({ from: 0, to: 2, columns: ["c1", "c0"], headings: true })).toBe("Town\tName\nLeeds\tada\nLeeds\tcy");
  });
  it("tries a changed step in its old place", async () => {
    const { show } = await start("Name\n ada\n");
    const shown = await show({ steps: [spaces, upper], trial: { step: { ...upper, mode: "title" } as Step, at: 1 } });
    expect(shown.list[0]).toMatchObject({ cells: ["Ada"], was: { 0: "ada" } });
    expect(shown.outcomes).toHaveLength(2);
  });
  it("remembers what the file says in every cell", async () => {
    const { show, machine } = await start("Name,Town\n ada ,leeds\n,\nbo,york\n");
    const shown = await show({ steps: [spaces, step("b", { kind: "blankRows" }), upper, step("s", { kind: "split", column: "c1", by: "e", at: "first", names: ["A", "B"], keep: true })] });
    expect(shown.list.map(({ id }) => id)).toEqual([0, 2]);
    const [name, town, fresh] = shown.columns.map(({ id }) => id);
    expect(machine.origin({ rows: [2, 0], columns: [name, town, fresh] })).toEqual([["bo", "york", null], [" ada ", "leeds", null]]);
  });
  it("has nothing left to do after a wash, whatever the table", async () => {
    const wash = async (text: string) => {
      const { machine, show, sheet } = await start(text);
      await show();
      const steps = await machine.wash({ chosen: [], refused: [], kinds: null, id: "w" });
      const { file } = await machine.export({ name: "a.csv", options: exportDefaults, sheets: [{ sheet, reading: { heading: 1 }, steps }] });
      return { steps, text: await file.text() };
    };
    for (let seed = 1; seed <= 60; seed += 1) {
      const once = await wash(toText(dirtyTable(seed), ",", false).join(""));
      const twice = await wash(once.text);
      expect([seed, twice.steps]).toEqual([seed, []]);
    }
  });
  it("reads back every cell that it wrote", async () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const table = dirtyTable(seed);
      for (const separator of [",", ";", "\t", "|"] as const) {
        const { show } = await start(toText(table, separator, true).join(""));
        const { list } = await show({ reading: { heading: 1, separator } });
        expect([seed, separator, list.map(({ cells }) => cells)]).toEqual([seed, separator, rowsOf(table)]);
      }
    }
  });
  it("lists dates that can be read in two ways", async () => {
    const { show } = await start("Day\n03/04/2026\n2026-05-01\n03/04/2026\nsoon\n");
    const shown = await show({ trial: { step: step("d", { kind: "dates", columns: ["c0"], order: "auto", format: "dmy.", language: "en", keepTime: true }), at: 0 } });
    expect(shown.trial).toMatchObject({ changed: 1, doubtful: 2, unread: 1, doubts: [{ column: "c0", value: "03/04/2026", count: 2 }], unreadable: [{ value: "soon" }] });
    expect(shown.list.map(({ stains }) => stains?.[0])).toEqual(["doubtful", undefined, "doubtful", "unread"]);
  });
  it("reports findings and stains the cells they are about", async () => {
    const { show, machine, reports } = await start("Name,Mail\n Ada ,ada@example.org\nBob,bob\nBob,bob\nCy,cy@example.org\nDi,di@example.org\nEve,eve@example.org\nFay,fay@example.org\n");
    const shown = await show();
    await machine.inspect();
    expect(reports[0].version).toBe(shown.version);
    expect(reports[0].findings.map(({ kind }) => kind)).toEqual(["spaces", "doubles", "strays"]);
    expect(machine.rows({ version: shown.version, from: 0, to: 3 })).toMatchObject([{ stains: { 0: "spaces" } }, { stains: { 1: "stray" } }, { state: "double" }]);
    expect(machine.rows({ version: 99, from: 0, to: 3 })).toBeNull();
  });
  it("jumps from one stained cell to the next and starts again at the top", async () => {
    const { show, machine } = await start("Name,Mail\nAda,ada@example.org\nBob,bob\nCy,cy@example.org\nDi,di@example.org\nEve,eve\nFay,fay@example.org\nGus,gus@example.org\n");
    await show();
    await machine.inspect();
    const next = (after: number) => machine.seek({ stain: "stray", column: "c1", after });
    expect([next(-1), next(1), next(4)]).toEqual([{ row: 1, column: 1 }, { row: 4, column: 1 }, { row: 1, column: 1 }]);
    expect(machine.seek({ stain: "lost", column: null, after: -1 })).toBeNull();
  });
  it("marks the cells that break a rule, and shows only their rows when asked", async () => {
    const { show } = await start("Name,Phone\nada,1\nbob,\ncy,3\ndi,  \n");
    const rule = step("r", { kind: "check", columns: ["c1"], test: "filled", values: [] });
    const all = await show({ trial: { step: rule, at: 0 } });
    expect(all.trial).toMatchObject({ changed: 0, unread: 2 });
    expect(all.list.map(({ stains }) => stains?.[1])).toEqual([undefined, "broken", undefined, "broken"]);
    expect((await show({ trial: { step: rule, at: 0 }, touched: true })).list.map(({ id }) => id)).toEqual([1, 3]);
    // Done, it changes nothing and still says how many there are.
    expect(await show({ steps: [rule] })).toMatchObject({ outcomes: [{ changed: 0, unread: 2 }], size: { rows: 4, columns: 2 } });
  });
  it("names the worksheets that Excel does not show", async () => {
    const { machine } = await start("A\n1\n");
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    for (const name of ["Old", "Data"]) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["A"], [name]]), name);
    book.Workbook = { Sheets: [{ Hidden: 1 }, { Hidden: 0 }] };
    const file = new Blob([XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer]);
    expect(await machine.open({ slot: "main", name: "a.xlsx", file, language: "en", columnName: "" })).toEqual({ sheets: ["Data", "Old"], hidden: ["Old"], sheet: "Data" });
  });
  it("goes back to the table before a step while that step is being changed", async () => {
    const { show, machine } = await start("Name,Town\nada,Leeds\nbob,York\n");
    const split: Step = { id: "s", kind: "split", column: "c1", by: "e", at: "first", names: ["A", "B"], keep: false };
    const first = await show({ steps: [upper, split], trial: { step: null, at: 0 } });
    expect(first.list.map(({ cells }) => cells)).toEqual([["ada", "Leeds"], ["bob", "York"]]);
    expect(first.before.map(({ id }) => id)).toEqual(["c0", "c1"]);
    expect(first.size).toEqual({ rows: 2, columns: 3 });
    // What is found out about the finished table does not change what is on screen.
    await machine.inspect();
    expect(machine.rows({ version: first.version, from: 0, to: 1 })?.[0].cells).toEqual(["ada", "Leeds"]);
    const tried = await show({ steps: [upper, split], trial: { step: { ...split, by: "o" }, at: 1 } });
    expect(tried.before.map(({ name }) => name)).toEqual(["Name", "Town"]);
    // The column that goes stands where it was, in front of the two that come.
    expect(tried.columns.map(({ name, state }) => [name, state])).toEqual([["Name", undefined], ["Town", "gone"], ["A", "fresh"], ["B", "fresh"]]);
    expect(tried.list[1].cells).toEqual(["BOB", "", "Y", "rk"]);
  });
  it("knows the values of a column before and after any step", async () => {
    const { show, machine } = await start("Name\nada\nbob\nada\n");
    await show({ steps: [upper] });
    expect(machine.values({ column: "c0", search: "", at: 0 }).values).toEqual([["ada", 2], ["bob", 1]]);
    expect(machine.values({ column: "c0", search: "b", at: null })).toEqual({ values: [["BOB", 1]], all: 1 });
  });
  it("keeps the open file when the next one cannot be read", async () => {
    const { show, machine } = await start("Name\nada\n");
    await expect(machine.open({ slot: "main", name: "b.csv", file: new Blob(["\n\n"]), language: "en", columnName: "" })).rejects.toThrow("empty");
    expect((await show()).list).toHaveLength(1);
  });
  it("keeps the newest file, even when an older one takes longer to read", async () => {
    const { machine, show } = await start("Name\nada\n");
    const late = new Blob(["Late\n1\n"]);
    late.arrayBuffer = async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return new TextEncoder().encode("Late\n1\n").buffer;
    };
    const open = (name: string, file: Blob) => machine.open({ slot: "main", name, file, language: "en", columnName: "" });
    await Promise.all([open("late.csv", late), open("new.csv", new Blob(["New\n1\n"]))]);
    expect((await show()).columns).toMatchObject([{ name: "New" }]);
  });
  it("gives up on a question when a newer one comes in", async () => {
    const { machine } = await start("A\n1\n");
    const ask = { sheet: "", reading: {}, steps: [], trial: null, search: "", touched: false };
    const [first, second] = await Promise.all([machine.show(ask), machine.show(ask)]);
    expect(first).toBeNull();
    expect(second).toMatchObject({ version: 2 });
  });
  it("washes everything that is ticked, looking again after each round", async () => {
    const { show, machine } = await start(societyCsv());
    await show();
    const steps = await machine.wash({ chosen: [], refused: ["fillers"], kinds: null, id: "w" });
    const kinds = steps.map(({ kind }) => kind);
    expect(kinds.slice(0, 4)).toEqual(["letters", "spaces", "blankRows", "blankColumns"]);
    expect(kinds).not.toContain("fillers");
    expect(kinds.at(-1)).toBe("doubles");
    const { list } = await show({ steps });
    // Otto Blume stands in the list twice, typed so differently that only the wash shows it.
    expect(list.filter(({ cells }) => cells[0] === "Otto Blume")).toHaveLength(1);
    expect((await machine.wash({ chosen: [], refused: [], kinds: ["doubles"], id: "x" })).map(({ kind }) => kind)).toEqual([]);
    // No merge may bring back a space that an earlier step took out.
    expect(list.flatMap(({ cells }) => cells).filter((text) => text !== text.trim())).toEqual([]);
  });
  it("lists everything that the steps have changed, with the rows of the file", async () => {
    const { machine, show, sheet } = await start("Name,Town\n ada ,Leeds\n,\nbob,York\n");
    const steps = [spaces, { ...upper, off: true }, step("b", { kind: "blankRows" }), step("d", { kind: "drop", columns: ["c1"] })];
    await show({ steps });
    const { file, lines } = await machine.changes({ sheet, reading: {}, steps, names: ["Spaces", "Case", "Empty rows", "Columns"], headings: ["Step", "Row", "Column", "Before", "After"], read: { name: "Reading", notes: ["1 line above the headings was left out."] }, options: { ...exportDefaults, mark: false }, name: "a" });
    expect((await file.text()).split("\r\n")).toEqual(["Step,Row,Column,Before,After", "Reading,,,,1 line above the headings was left out.", 'Spaces,1,Name," ada ",ada', "Empty rows,2,,,", "Columns,,Town,Town,"]);
    expect(lines).toBe(4);
  });
  it("looks columns up in a second file", async () => {
    const { show, machine } = await start("Name,Town\nAda,leeds\nBob,York\n");
    await show();
    await machine.open({ slot: "second", name: "b.csv", file: new Blob(["Place,Region\nLeeds,North\nYORK,North too\nHull,x\n"]), language: "en", columnName: "" });
    const peek = await machine.peek({ sheet: "", reading: {}, column: "c1", at: null });
    expect(peek.columns.map(({ name, share }) => [name, share])).toEqual([["Place", 1], ["Region", 0]]);
    const table = await machine.lookup({ sheet: "", reading: {}, key: "c0", columns: ["c1"], id: "t1", name: "b.csv" });
    const lookup = step("l", { kind: "lookup", column: "c1", table, loose: true, otherwise: "" });
    expect((await show({ steps: [lookup] })).list.map(({ cells }) => cells[2])).toEqual(["North", "North too"]);
    // After the first time only the name of the table is sent.
    const packed = { ...lookup, table: { ...table, keys: [], columns: [{ name: "Region", values: [] }] } } as Step;
    expect((await show({ steps: [packed, upper] })).list.map(({ cells }) => cells)).toEqual([["ADA", "leeds", "North"], ["BOB", "York", "North too"]]);
    // A town that is spelled in another way finds its partner when somebody says so.
    const misspelled = await start("Name,Town\nAda,Londn\nBob,York\nCy,Londn\nDi,Bath\n");
    await misspelled.show();
    await misspelled.machine.open({ slot: "second", name: "b.csv", file: new Blob(["Place,Region\nLondon,South\nYORK,North\n"]), language: "en", columnName: "" });
    const places = await misspelled.machine.lookup({ sheet: "", reading: {}, key: "c0", columns: ["c1"], id: "t2", name: "b.csv" });
    const near = { column: "c1", at: null, id: "t2" };
    expect(misspelled.machine.matches({ ...near, loose: true })).toEqual([{ from: "Londn", to: "London", count: 2, sure: false }]);
    expect(misspelled.machine.matches({ ...near, loose: false })).toEqual([{ from: "Londn", to: "London", count: 2, sure: false }, { from: "York", to: "YORK", count: 1, sure: true }]);
    const paired = step("p", { kind: "lookup", column: "c1", table: places, loose: true, otherwise: "-", pairs: [{ from: "Londn", to: "London" }] });
    expect((await misspelled.show({ steps: [paired] })).list.map(({ cells }) => cells[2])).toEqual(["South", "North", "South", "-"]);
    // Rows without a partner are counted, so that the form can say how many have one.
    const strict = await show({ trial: { step: { ...lookup, loose: false } as Step, at: 0 } });
    expect(strict.trial).toMatchObject({ unread: 2, size: { before: 2, after: 2 } });
  });
});

describe("many files", () => {
  it("washes every file and puts them under each other", async () => {
    const machine = new Machine();
    const options = { ...exportDefaults, mark: false };
    const results = [];
    const ids = branchFiles().map(({ name }) => name);
    for (const { name, text } of branchFiles()) results.push(await machine.batch({ id: name, book: name, sheet: null, name, file: new Blob([text]), language: "en", columnName: "", programme: null }));
    expect(results.every(({ rows }) => rows.after < rows.before)).toBe(true);
    // In April every day is below 13, so 04/08/2026 could be two days. Nobody guesses.
    expect(results.map(({ tally }) => tally.some(({ kind }) => kind === "dates"))).toEqual([true, true, true, false, true]);
    const { file, rows, columns } = await machine.gather({ ids, options, source: "File", name: "all" });
    expect(rows).toBe(results.reduce((sum, result) => sum + result.rows.after, 0));
    expect(columns).toBe(5);
    const lines = (await file.text()).split("\r\n");
    expect(lines[0]).toBe("File,Member,Town,Phone,Joined");
    expect(lines).toHaveLength(rows + 1);
    expect(await (await machine.take({ ids: ["january.csv"], options })).file.text()).toContain("Member,Town,Phone,Joined");
    // Only in January, February and April enough numbers say that they are American. The others lose their decoration and nothing else.
    const shapes = new Map(lines.slice(1).map((line) => [line.split(".")[0], line]).map(([month, line]) => [month, /,(\+1)?\d{10},(?:2026-\d\d-\d\d|\d\d\/\d\d\/2026)$/.exec(line)?.[1]]));
    expect([...shapes]).toEqual([["january", "+1"], ["february", "+1"], ["march", undefined], ["april", "+1"], ["may", undefined]]);
    expect(lines.slice(1).filter((line) => !line.startsWith("april")).every((line) => /^\w+\.csv,[^,]+,[^,]+,(?:\+1)?\d{10},2026-\d\d-\d\d$/.test(line))).toBe(true);
  });
  it("tells which headings a programme did not find", async () => {
    const machine = new Machine();
    const programme = makeProgramme("p", "Test", [upper], [{ id: "c0", name: "Customer" }]);
    const washed = await machine.batch({ id: "a", book: "a", sheet: null, name: "a.csv", file: new Blob(["Name\nada\n"]), language: "en", columnName: "", programme });
    expect(washed).toMatchObject({ missing: ["Customer"], tally: [], rows: { before: 1, after: 1 }, corner: { before: { headings: ["Name"], rows: [["ada"]] } } });
  });
  it("says in which files a rule is broken, and how each file was read", async () => {
    const machine = new Machine();
    const rules: Step[] = [step("a", { kind: "check", columns: ["c0", "c1"], test: "filled", values: [] }), step("b", { kind: "check", columns: ["c1"], test: "unique", values: [] })];
    const programme = makeProgramme("p", "Rules", rules, [{ id: "c0", name: "Name" }, { id: "c1", name: "No" }]);
    const wash = (name: string, text: string) => machine.batch({ id: name, book: name, sheet: null, name, file: new Blob([text]), language: "en", columnName: "", programme });
    expect(await wash("good.csv", "Name,No\nada,1\nbob,2\n")).toMatchObject({ broken: [], missing: [], found: { above: 0, astray: { rows: 0 } }, hidden: [] });
    const bad = await wash("bad.csv", "Members,,\nNo,Name,Town\n7,ada,Leeds\n7,,York, UK\n8,cy,Hull\n");
    expect(bad).toMatchObject({ broken: [{ test: "filled", columns: ["Name"], count: 1 }, { test: "unique", columns: ["No"], count: 2 }], found: { heading: 2, above: 1, astray: { rows: 1, line: 4 } } });
  });
  it("keeps columns apart whose headings only look alike", async () => {
    const machine = new Machine();
    const add = (id: string, text: string) => machine.batch({ id, book: id, sheet: null, name: `${id}.csv`, file: new Blob([text]), language: "en", columnName: "", programme: makeProgramme("p", "", [], []) });
    await add("a", "Item,Price €\nx,1\n");
    await add("b", "item,Price $\ny,2\n");
    const { file } = await machine.gather({ ids: ["a", "b"], options: { ...exportDefaults, mark: false }, source: null, name: "all" });
    expect((await file.text()).split("\r\n")).toEqual(["Item,Price €,Price $", "x,1,", "y,,2"]);
  });
  it("loses no column when headings look alike", async () => {
    const machine = new Machine();
    const add = (id: string, text: string) => machine.batch({ id, book: id, sheet: null, name: `${id}.csv`, file: new Blob([text]), language: "en", columnName: "", programme: makeProgramme("p", "", [], []) });
    await add("a", "Tel,Tel.,File\n1,2,x\n");
    await add("b", "tel,Town\n3,York\n");
    const { file } = await machine.gather({ ids: ["a", "b"], options: { ...exportDefaults, mark: false }, source: "File", name: "all" });
    expect((await file.text()).split("\r\n")).toEqual(["File,Tel,Tel.,File (2),Town", "a.csv,1,2,x,", "b.csv,3,,,York"]);
    machine.forget({ ids: ["a"] });
    expect(() => machine.take({ ids: ["a"], options: exportDefaults })).toThrow();
  });
  it("washes every worksheet of a workbook, and puts them into one workbook again", async () => {
    const machine = new Machine();
    const file = new Blob([await ordersBook()]);
    const wash = (id: string, sheet: string | null) => machine.batch({ id, book: "q3", sheet, name: "q3.xlsx", file, language: "en", columnName: "", programme: null });
    const orders = await wash("a", null);
    expect(orders).toMatchObject({ sheet: "Q3 Orders", sheets: ["Q3 Orders", "Sales Reps"] });
    const reps = await wash("b", "Sales Reps");
    expect(reps).toMatchObject({ sheet: "Sales Reps", rows: { before: 6, after: 6 } });
    const { file: book, cut } = await machine.take({ ids: ["a", "b"], options: { ...exportDefaults, kind: "xlsx" } });
    expect(cut).toBe(0);
    const { sheets } = await machine.open({ slot: "main", name: "clean.xlsx", file: book, language: "en", columnName: "" });
    expect(sheets).toEqual(["Q3 Orders", "Sales Reps"]);
    const all = await machine.gather({ ids: ["a", "b"], options: { ...exportDefaults, mark: false }, source: "File", name: "all" });
    expect(all.rows).toBe(orders.rows.after + reps.rows.after);
    const lines = (await all.file.text()).split("\r\n");
    expect([lines[1], lines[lines.length - 1]].map((line) => line.split(",")[0])).toEqual(["q3.xlsx (Q3 Orders)", "q3.xlsx (Sales Reps)"]);
  });
});
