import { locale, plural, t } from "@/i18n";
import type { Column, Dataset, Row } from "./types";

// Keep translation keys (or a formatter with its original arguments) in history,
// so changing the language never has to parse an already rendered message.
export type Message = string | (() => string);

export function display(message: Message) {
  return typeof message === "function" ? message() : t(message);
}

// Keep just the message arguments in live notifications, independent of the grid.
export function notice(message: Message) {
  const describe = () => display(message);
  return { summary: describe(), describe };
}

export function columnMessage(key: string, column?: Column): Message {
  return () => t(key, { name: column?.generated?.() ?? column?.name ?? "" });
}

export function formatCount(n: number) {
  return n.toLocaleString(locale());
}

export function gridSize(rowCount: number, columnCount: number) {
  const rows = plural(rowCount, "{count} row", "{count} rows");
  const columns = plural(columnCount, "{count} column", "{count} columns");
  return `${rows} × ${columns}`;
}

export function dimensions(ds: Dataset) {
  return gridSize(ds.rows.length, ds.columns.length);
}

export function sizeMessage(ds: Dataset): Message {
  const rowCount = ds.rows.length;
  const columnCount = ds.columns.length;
  return () => gridSize(rowCount, columnCount);
}

// Project only the labels attached by the sample loader or blank-heading fallback.
// The localized values are shared by the grid, search, tools and downloads.
export function displayDataset(ds: Dataset, sample: boolean): Dataset {
  const columns = ds.columns.map((col) => col.generated ? { ...col, name: col.generated() } : col);
  const rows = sample ? ds.rows.map((row) => {
    if (!row.sampleLabels) return row;
    const copy: Row = columns.map((col, i) => row.sampleLabels?.[col.id]?.() ?? row[i]);
    copy.sampleLabels = row.sampleLabels;
    return copy;
  }) : ds.rows;
  return { columns, rows };
}

// A column projection changes cell indices, but the bindings use column IDs.
export function projectRow(row: Row, values: string[]): Row {
  const result: Row = values;
  if (row.sampleLabels) result.sampleLabels = row.sampleLabels;
  return result;
}
