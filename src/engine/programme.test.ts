import { describe, expect, it } from "vitest";
import { phoneDefaults } from "./phones";
import { fitProgramme, makeProgramme, openProgramme, readSteps, writeProgramme } from "./programme";
import { type Step, wash } from "./steps";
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
  it("refuses files that are not a programme", () => {
    for (const text of ["", "{}", "[1]", '{"type":"cleansheet programme"}', '{"type":"cleansheet programme","id":"x","name":"y","columns":[],"steps":[{"id":"1","kind":"explode"}]}', '{"type":"cleansheet programme","id":"x","name":"y","columns":[],"steps":[{"id":"1","kind":"case","columns":"all","mode":"shout","onlyFlat":true}]}']) expect(openProgramme(text)).toBeNull();
  });
  it("reads the steps of a draft back", () => {
    expect(readSteps(JSON.parse(JSON.stringify(steps)))).toEqual(steps);
    expect(readSteps([{ id: "1", kind: "rows", drop: [1.5] }])).toBeNull();
    expect(readSteps("steps")).toBeNull();
  });
});
