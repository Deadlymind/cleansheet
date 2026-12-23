/** A list of everything that was done to a table, for whoever has to show it later: one line for each cell, row or column. */
import { isBlank, placeOf, rowOf, type Table } from "./table";

/** One step with the table before and after it. */
export type Done = { name: string; before: Table; after: Table; /** 1 for each row that is gone after it. */ gone?: Uint8Array };

/** What happened to the file before the first step: a sentence for each thing that was left out or named while it was read. */
export type Read = { name: string; notes: readonly string[] };

/** `headings` name the columns of the list: step, row, column, text before, text after. Rows are numbered as in the opened file. */
export function listChanges(steps: readonly Done[], headings: readonly string[], read?: Read): Table {
  const cells: string[][] = [[], [], [], [], []];
  const add = (...line: readonly [step: string, row: string, column: string, before: string, after: string]) => line.forEach((text, place) => cells[place].push(text));
  for (const note of read?.notes ?? []) add(read?.name ?? "", "", "", "", note);
  for (const { name, before, after, gone } of steps) {
    const start = cells[0].length;
    for (const [old, column] of before.columns.entries()) {
      const place = placeOf(after, column.id);
      if (place < 0) {
        add(name, "", column.name, column.name, "");
        continue;
      }
      if (after.columns[place].name !== column.name) add(name, "", column.name, column.name, after.columns[place].name);
      // Rows that go or move take their cells along, so there the texts themselves stay as they are.
      if (before.rows !== after.rows || before.cells[old] === after.cells[place]) continue;
      const [was, now] = [before.cells[old], after.cells[place]];
      for (let row = 0; row < was.length; row += 1) if (was[row] !== now[row]) add(name, String(before.rows[row] + 1), column.name, was[row], now[row]);
    }
    for (const column of after.columns) if (placeOf(before, column.id) < 0) add(name, "", column.name, "", column.name);
    if (gone) before.rows.forEach((id, row) => gone[row] && add(name, String(id + 1), "", rowOf(before, row).filter((text) => !isBlank(text)).join(" | "), ""));
    // Rows or columns stand in another order now: there is nothing to say about a single one.
    const moved = before.rows !== after.rows || before.columns.some(({ id }, place) => after.columns[place]?.id !== id);
    if (cells[0].length === start && moved) add(name, "", "", "", "");
  }
  return { columns: headings.map((heading, place) => ({ id: `c${place}`, name: heading })), cells, rows: cells[0].map((_, row) => row) };
}
