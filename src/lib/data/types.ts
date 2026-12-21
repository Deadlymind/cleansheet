/**
 * Core data model. Every cell is stored as a string so that values such as
 * phone numbers, ZIP codes and IDs keep their leading zeros end to end.
 */
export interface Column {
  id: string;
  name: string;
  /** Only for generated headings. Explicit renames remove this binding. */
  generated?: () => string;
}

/** Only built-in sample rows carry labels, keyed by stable column ID. */
export type Row = string[] & { sampleLabels?: Record<string, () => string> };

export interface Dataset {
  columns: Column[];
  /** rows[r][c] is the value of column `columns[c]` in row r. */
  rows: Row[];
}

export interface TransformResult {
  dataset: Dataset;
  /** How many rows, columns or cells were affected. 0 means nothing changed. */
  changed: number;
  /** Human readable outcome, shown in a toast. */
  summary: string;
  /** Render again if the language changes while the toast is visible. */
  describe: () => string;
}

export type SourceKind = "csv" | "xlsx";

export interface SourceFile {
  name: string;
  size: number;
  kind: SourceKind;
  sample?: boolean;
}

export interface DatasetStats {
  rows: number;
  columns: number;
  cells: number;
  emptyCells: number;
  emptyRows: number;
  emptyColumns: number;
  duplicateRows: number;
  cellsWithExtraSpaces: number;
}

let columnCounter = 0;

export function newColumnId(): string {
  columnCounter += 1;
  return `c${columnCounter}_${Math.random().toString(36).slice(2, 7)}`;
}
