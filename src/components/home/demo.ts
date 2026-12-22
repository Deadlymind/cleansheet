/**
 * The wash on the home page: the first rows of the sock society's list and seven steps over them.
 * Each step is found and run by the same engine as in the editor, on what the step before has left.
 */
import { type FindingKind, inspect } from "@/engine/findings";
import { phoneDefaults } from "@/engine/phones";
import { profileOf } from "@/engine/profile";
import { hangingPart } from "@/engine/sample";
import { type Job, run } from "@/engine/steps";
import type { Table } from "@/engine/table";

export const demoSteps = ["letters", "spaces", "blankRows", "similar", "phones", "dates", "doubles"] as const satisfies readonly FindingKind[];
export type DemoStep = (typeof demoSteps)[number];

export type DemoCell = {
  /** The text after each step. The first one is the text at the start. */
  texts: readonly string[];
  /** The steps that find something to do in this cell, by number from 1. */
  marks: readonly number[];
};
export type DemoRow = {
  id: number;
  cells: readonly DemoCell[];
  /** The step that takes the row out, or 0. */
  gone: number;
  /** The step that would take it out, whether it is switched on or not. */
  mark: number;
};
export type Demo = {
  headings: readonly string[];
  rows: readonly DemoRow[];
  /** What each step finds to do, whether it is switched on or not. */
  counts: readonly { count: number; unit: "cells" | "rows" | "columns" }[];
};

/**
 * The one step that needs more than these few rows: the whole file has mostly American numbers, so that is
 * where a number without a country code belongs. The test compares this with what the engine finds in the file.
 */
export const phoneJob: Job = { kind: "phones", columns: ["c2"], ...phoneDefaults, home: "1" };

const profilesOf = (table: Table) => table.columns.map((column, place) => profileOf(table.cells[place], column.name));

export function demo(off: ReadonlySet<DemoStep> = new Set()): Demo {
  const start = hangingPart();
  const tables = [start];
  const marks = new Map<string, number[]>();
  const rowMarks = new Map<number, number>();
  const counts: Demo["counts"][number][] = [];
  demoSteps.forEach((kind, index) => {
    const before = tables[index];
    const job = kind === "phones" ? phoneJob : inspect(before, profilesOf(before)).find((finding) => finding.kind === kind)?.job;
    const done = job ? run(before, { id: kind, ...job }) : null;
    counts.push({ count: done?.changed ?? 0, unit: done?.unit ?? "cells" });
    if (done?.gone) done.gone.forEach((gone, row) => gone && rowMarks.set(before.rows[row], index + 1));
    else if (done)
      before.rows.forEach((id, row) => {
        before.cells.forEach((cells, column) => {
          if (cells[row] === done.table.cells[column][row]) return;
          const key = `${id}:${column}`;
          marks.set(key, [...(marks.get(key) ?? []), index + 1]);
        });
      });
    tables.push(done && !off.has(kind) ? done.table : before);
  });
  const places = tables.map((table) => new Map(table.rows.map((id, row) => [id, row])));
  const rows = start.rows.map((id): DemoRow => {
    const gone = places.findIndex((place) => !place.has(id));
    return {
      id,
      gone: gone < 0 ? 0 : gone,
      mark: rowMarks.get(id) ?? 0,
      cells: start.columns.map((_, column) => {
        const texts: string[] = [];
        tables.forEach((table, step) => {
          const row = places[step].get(id);
          // A row that is gone keeps the text it had, for as long as it takes to leave.
          texts.push(row === undefined ? texts[step - 1] : table.cells[column][row]);
        });
        return { texts, marks: marks.get(`${id}:${column}`) ?? [] };
      }),
    };
  });
  return { headings: start.columns.map(({ name }) => name), rows, counts };
}

/** The last step up to `stage` that changed the text of a cell, or 0. */
export function lastChange({ texts }: DemoCell, stage: number): number {
  for (let step = stage; step > 0; step -= 1) if (texts[step] !== texts[step - 1]) return step;
  return 0;
}

/** Steps that still have something to do in a cell: the ones to come, and the ones that are switched off. */
export const pending = (marks: readonly number[], stage: number, off: ReadonlySet<DemoStep>): readonly number[] => marks.filter((step) => step > stage || off.has(demoSteps[step - 1]));
