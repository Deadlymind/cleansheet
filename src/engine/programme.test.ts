import { describe, expect, it } from "vitest";
import { numberDefaults } from "./numbers";
import { phoneDefaults } from "./phones";
import { fitProgramme, knowing, makeProgramme, openProgramme, readSteps, writeProgramme } from "./programme";
import { type Job, type Step, wash } from "./steps";
import { rowsOf, tableOf } from "./table";

const march = tableOf(["Name", "Town", "Phone"], [[" ada ", "new york", "(212) 555-0143"]]);
const steps: Step[] = [
  { id: "a", kind: "spaces", columns: "all", repeated: true, breaks: false, invisible: true },
  { id: "b", kind: "phones", columns: ["c2"], ...phoneDefaults, home: "1" },
  { id: "c", kind: "split", column: "c1", by: " ", at: "first", names: ["One", "Two"], keep: false },
  { id: "d", kind: "case", columns: ["c.0"], mode: "upper", onlyFlat: false },
  { id: "e", kind: "edit", cells: [{ row: 0, column: "c0", value: "Ada" }] },
  { id: "f", kind: "blankRows", off: true },
];

describe("programmes", () => {
  const programme = makeProgramme("p1", "Members", steps, march.columns);

  it("leaves out hand edits and steps that are switched off", () => {
    expect(programme.steps.map(({ id }) => id)).toEqual(["a", "b", "c", "d"]);
    expect(programme.columns.map(({ name }) => name)).toEqual(["Town", "Phone"]);
  });
  it("finds the columns of the next file by their headings", () => {
    const april = tableOf(["PHONE", "Joined", "town ", "Name"], [["212 555 0199", "x", "los angeles", "Bo"]]);
    let count = 0;
    const { steps: fitted, missing } = fitProgramme(programme, april, () => `n${(count += 1)}`);
    expect(missing).toEqual([]);
    const clean = wash(april, fitted).table;
    expect(clean.columns.map(({ name }) => name)).toEqual(["PHONE", "Joined", "One", "Two", "Name"]);
    expect(rowsOf(clean)).toEqual([["+12125550199", "x", "LOS", "angeles", "Bo"]]);
  });
  it("takes no other column for the one it knows", () => {
    const columns = ["Price €", "Name", "E-mail", "Straße"].map((name, place) => ({ id: `p${place}`, name }));
    const list = columns.map(({ id }, place): Step => ({ id: `s${place}`, kind: "case", columns: [id], mode: "upper", onlyFlat: false }));
    const fit = (...names: string[]) => {
      const { steps: fitted, missing } = fitProgramme({ columns, steps: list }, tableOf(names, []));
      return { found: fitted.map((one) => (one.kind === "case" ? names[Number(one.columns[0].slice(1))] ?? null : null)), missing };
    };
    expect(fit("price €", " NAME", "Email", "Strasse")).toEqual({ found: ["price €", " NAME", "Email", "Strasse"], missing: [] });
    expect(fit("Price $", "Name (2)", "Mail", "Street")).toEqual({ found: [null, null, null, null], missing: ["Price €", "Name", "E-mail", "Straße"] });
    // Two columns could be the one. The one that is written just like it wins, and without it nobody guesses.
    expect(fit("Price €", "Name", "e mail", "E-mail")).toMatchObject({ found: ["Price €", "Name", "E-mail", null] });
    expect(fit("Price €", "Name", "Email", "Émail")).toMatchObject({ missing: ["E-mail", "Straße"] });
  });
  it("takes along what the first file has taught it about dates and numbers", () => {
    const jobs: Job[] = [
      { kind: "dates", columns: ["c0"], order: "auto", format: "iso", language: "en", keepTime: true },
      { kind: "numbers", columns: ["c1"], ...numberDefaults },
    ];
    const list = jobs.map((job, index): Step => ({ id: `s${index}`, ...job }));
    const long = tableOf(["Day", "Sum"], [["03/19/2026", "1.234,50"], ["04/08/2026", "2.000"]]);
    const short = tableOf(["Day", "Sum"], [["04/08/2026", "2.000"]]);
    const { outcomes } = wash(long, list);
    expect(outcomes.map((outcome) => outcome?.learnt)).toEqual(["month", ","]);
    // Alone, the short list cannot be read. With the programme it can.
    expect(rowsOf(wash(short, list).table)).toEqual([["04/08/2026", "2.000"]]);
    const made = makeProgramme("p2", "Sums", list.map((step, index) => knowing(step, outcomes[index]?.learnt)), long.columns);
    const passedOn = openProgramme(writeProgramme(made));
    expect(passedOn?.steps).toEqual(made.steps);
    expect(rowsOf(wash(short, fitProgramme(made, short).steps).table)).toEqual([["2026-04-08", "2000"]]);
    // What the next file shows by itself counts more.
    const other = tableOf(["Day", "Sum"], [["19/03/2026", "2.5"], ["04/08/2026", "2.000"]]);
    expect(rowsOf(wash(other, fitProgramme(made, other).steps).table)[1]).toEqual(["2026-08-04", "2.000"]);
  });
  it("says which columns are not there and does the rest", () => {
    const other = tableOf(["Name", "Telephone"], [[" bo ", "212 555 0199"]]);
    const { steps: fitted, missing } = fitProgramme(programme, other);
    expect(missing).toEqual(["Town", "Phone"]);
    const { table, outcomes } = wash(other, fitted);
    expect(rowsOf(table)).toEqual([["bo", "212 555 0199"]]);
    expect(outcomes[1]).toMatchObject({ changed: 0, problem: "noColumn" });
  });
  it("survives being written to a file", () => {
    expect(openProgramme(writeProgramme(programme))).toEqual({ ...programme });
    expect(openProgramme(`\ufeff${writeProgramme(programme)}`)).toEqual({ ...programme });
  });
  it("takes back whatever it has written, however long", () => {
    const long = "x".repeat(40_000);
    const many: Step[] = [
      { id: "a", kind: "replace", columns: "all", find: long, replace: long, matchCase: false, wholeCell: false, pattern: false },
      { id: "b", kind: "merge", column: "c0", groups: [{ to: long, from: Array.from({ length: 120_000 }, (_, index) => `${index}`) }], loose: true },
      { id: "c", kind: "split", column: "c0", by: long, at: "every", names: Array.from({ length: 60 }, (_, index) => `${index}`), keep: true },
    ];
    const made = makeProgramme("p", long, many, [{ id: "c0", name: long }]);
    expect(JSON.stringify(readSteps(many)) === JSON.stringify(many)).toBe(true);
    expect(openProgramme(writeProgramme(made))?.name === long).toBe(true);
  });
  it("reads what older versions have written, and what this one adds", () => {
    const old: Step[] = [
      { id: "a", kind: "phones", columns: ["c0"], style: "world", home: "1", codes: [], bareLength: 0, addZero: false, keepPlus: true, dropExtension: false },
      { id: "b", kind: "dates", columns: ["c0"], order: "auto", format: "iso", language: "en", keepTime: true },
      { id: "c", kind: "lookup", column: "c0", table: { id: "t", name: "b.csv", key: "Town", keys: ["Leeds"], columns: [{ name: "Region", values: ["North"] }] }, loose: true, otherwise: "" },
    ];
    const now: Step[] = [
      { ...old[0], kind: "phones", style: "pattern", pattern: "(###) ###-####" } as Step,
      { ...old[1], kind: "dates", century: "1900" } as Step,
      { ...old[2], kind: "lookup", pairs: [{ from: "Leds", to: "Leeds" }] } as Step,
      { id: "d", kind: "spaces", columns: ["c0"], ends: false, repeated: false, breaks: true, invisible: false },
      { id: "e", kind: "check", columns: ["c0"], test: "inList", values: ["open", "closed"] },
    ];
    for (const list of [old, now]) expect(readSteps(JSON.parse(JSON.stringify(list)))).toEqual(list);
    expect(openProgramme(writeProgramme(makeProgramme("p", "Rules", now, march.columns)))?.steps).toEqual(now);
    for (const odd of [{ style: "roman" }, { pattern: 7 }]) expect(readSteps([{ ...old[0], ...odd }])).toBeNull();
    expect(readSteps([{ ...now[4], test: "pretty" }])).toBeNull();
  });
  it("refuses files that are not a programme", () => {
    for (const text of ["", "{}", "[1]", '{"type":"cleansheet programme"}', '{"type":"cleansheet programme","id":"x","name":"y","columns":[],"steps":[{"id":"1","kind":"explode"}]}', '{"type":"cleansheet programme","id":"x","name":"y","columns":[],"steps":[{"id":"1","kind":"case","columns":"all","mode":"shout","onlyFlat":true}]}']) expect(openProgramme(text)).toBeNull();
  });
  it("reads the steps of a draft back", () => {
    expect(readSteps(JSON.parse(JSON.stringify(steps)))).toEqual(steps);
    expect(readSteps([{ id: "1", kind: "rows", drop: [1.5] }])).toBeNull();
    expect(readSteps("steps")).toBeNull();
  });
});
