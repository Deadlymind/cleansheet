import { describe, expect, it } from "vitest";
import { type Done, listChanges } from "./changes";
import { type Job, run } from "./steps";
import { rowsOf, type Table, tableOf } from "./table";

/** Runs the jobs one after the other and lists what they have done. */
function listOf(table: Table, jobs: readonly Job[]): string[][] {
  let now = table;
  const steps = jobs.map((job, index): Done => {
    const before = now;
    const { table: after, gone } = run(before, { id: `s${index}`, ...job });
    now = after;
    return { name: job.kind, before, after, gone };
  });
  return rowsOf(listChanges(steps, ["Step", "Row", "Column", "Before", "After"]));
}

describe("the list of changes", () => {
  const table = tableOf(["Name", "Town"], [[" ada ", "Leeds"], ["", ""], ["bob", "York"], ["ada", "Leeds"]]);
  it("has a line for every cell and every row, with the numbers they have in the file", () => {
    const jobs: Job[] = [
      { kind: "spaces", columns: "all", repeated: true, breaks: false, invisible: true },
      { kind: "blankRows" },
      { kind: "doubles", columns: "all", ignoreCase: true, ignoreSpaces: true, keep: "last" },
      { kind: "case", columns: ["c0"], mode: "title", onlyFlat: false },
    ];
    expect(listOf(table, jobs)).toEqual([
      ["spaces", "1", "Name", " ada ", "ada"],
      ["blankRows", "2", "", "", ""],
      ["doubles", "1", "", "ada | Leeds", ""],
      ["case", "3", "Name", "bob", "Bob"],
      ["case", "4", "Name", "ada", "Ada"],
    ]);
  });
  it("names columns that come, go or get another heading, and steps that only move things", () => {
    const jobs: Job[] = [
      { kind: "sort", by: [{ column: "c1", down: true }] },
      { kind: "split", column: "c0", by: " ", at: "first", names: ["First", "Last"], keep: false },
      { kind: "rename", column: "c1", name: "Place" },
      { kind: "move", column: "c1", to: 0 },
      { kind: "blankRows" },
      { kind: "blankRows" },
    ];
    expect(listOf(table, jobs)).toEqual([
      ["sort", "", "", "", ""],
      ["split", "", "Name", "Name", ""],
      ["split", "", "First", "", "First"],
      ["split", "", "Last", "", "Last"],
      ["rename", "", "Town", "Town", "Place"],
      ["move", "", "", "", ""],
      ["blankRows", "2", "", "", ""],
    ]);
  });
});
