/**
 * The table every part of the app works on.
 *
 * A cell is always text, so 00042, +44 and 1.10 stay exactly what they are.
 * Cells are kept by column: a step that touches one column copies one column,
 * and all versions of a table share the columns that did not change.
 */
export type Column = { readonly id: string; readonly name: string };
export type Cells = readonly string[];
export type Table = {
  readonly columns: readonly Column[];
  /** cells[c][r] is the text in column c of row r. */
  readonly cells: readonly Cells[];
  /** Where each row stood in the opened file, counted from 0. Hand edits find their row by it. */
  readonly rows: readonly number[];
};

/** Which columns a step works on, by id. */
export type Columns = "all" | readonly string[];

export const placeOf = (table: Table, id: string): number => table.columns.findIndex((column) => column.id === id);

/** The places of the wanted columns, in the order of the table, and the ids it does not have. */
export function placesOf(table: Table, wanted: Columns): { places: number[]; missing: string[] } {
  if (wanted === "all") return { places: table.columns.map((_, index) => index), missing: [] };
  const ids = new Set(wanted);
  const places: number[] = [];
  table.columns.forEach((column, index) => {
    if (ids.delete(column.id)) places.push(index);
  });
  return { places, missing: [...ids] };
}

/** The rows with these places, in this order. */
export function take(table: Table, order: readonly number[]): Table {
  return {
    columns: table.columns,
    cells: table.cells.map((column) => order.map((row) => column[row])),
    rows: order.map((row) => table.rows[row]),
  };
}

/** The table without the marked rows. */
export function without(table: Table, gone: Uint8Array): Table {
  const kept: number[] = [];
  for (let row = 0; row < table.rows.length; row += 1) if (!gone[row]) kept.push(row);
  return take(table, kept);
}

/** The same table with other cells in some columns. */
export function withCells(table: Table, changed: ReadonlyMap<number, Cells>): Table {
  return { ...table, cells: table.cells.map((column, index) => changed.get(index) ?? column) };
}

/** Characters that take no room on screen. The joiners are left out: they hold emoji and Persian words together. */
export const unseen = /[\u00ad\u180e\u200b\u200e\u200f\u2060-\u2064\ufeff]/g;
const nothing = /^[\s\u00ad\u180e\u200b-\u200f\u2060-\u2064]*$/;

/** True for a cell that looks empty, whatever invisible characters it holds. */
export function isBlank(value: string): boolean {
  if (value === "") return true;
  const first = value.charCodeAt(0);
  // Almost every cell starts with a visible character, and then the slower test is not needed.
  if (first > 32 && first < 127) return false;
  return nothing.test(value);
}

/** Headings that are all different: "City", "City" and "City (2)" become "City", "City (3)" and "City (2)". */
export function uniqueNames(names: readonly string[]): string[] {
  const asked = new Set(names.map((name) => name.toLowerCase()));
  const used = new Set<string>();
  return names.map((name) => {
    if (!used.has(name.toLowerCase())) {
      used.add(name.toLowerCase());
      return name;
    }
    let count = 2;
    let next = `${name} (${count})`;
    while (used.has(next.toLowerCase()) || asked.has(next.toLowerCase())) {
      count += 1;
      next = `${name} (${count})`;
    }
    used.add(next.toLowerCase());
    return next;
  });
}

/** A table from rows of text. Short rows are filled up. */
export function tableOf(names: readonly string[], rows: readonly (readonly string[])[]): Table {
  return {
    columns: names.map((name, index) => ({ id: `c${index}`, name })),
    cells: names.map((_, column) => rows.map((row) => row[column] ?? "")),
    rows: rows.map((_, index) => index),
  };
}

/** One row as a list of texts. */
export const rowOf = (table: Table, row: number): string[] => table.cells.map((column) => column[row]);

/** The upper corner of a table, to show on a small cloth. */
export type Corner = { headings: readonly string[]; rows: readonly (readonly string[])[] };
export const cornerOf = ({ columns, cells, rows }: Table): Corner => ({ headings: columns.slice(0, 4).map(({ name }) => name), rows: rows.slice(0, 9).map((_, row) => cells.slice(0, 4).map((column) => column[row])) });

/** All rows as lists of texts. */
export const rowsOf = (table: Table): string[][] => table.rows.map((_, row) => rowOf(table, row));

/** How often each text stands in a column. */
export function countValues(cells: Cells): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of cells) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}
