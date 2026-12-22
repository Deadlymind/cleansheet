/** What the page and the washing machine (the worker) say to each other. */
import type { ExportOptions } from "@/engine/export";
import type { Finding } from "@/engine/findings";
import type { ColumnKind, Profile } from "@/engine/profile";
import type { Programme } from "@/engine/programme";
import type { Found, Reading, ReadProblem } from "@/engine/read";
import type { Group } from "@/engine/similar";
import type { Job, Lookup, Outcome, Step } from "@/engine/steps";
import type { Column, Corner } from "@/engine/table";

/** The table to show: a sheet, how to read it, and the steps to run over it. */
export type Ask = {
  sheet: string;
  reading: Reading;
  steps: readonly Step[];
  /** A step that is only tried out. It runs after the first `at` steps, and the rest have to wait. */
  trial: { step: Step; at: number } | null;
  search: string;
  /** Only rows that the trial changes. */
  touched: boolean;
};

export type Summary = Pick<Outcome, "unit" | "changed" | "doubtful" | "unread" | "missing" | "problem">;

/** A value that can be read in two ways, or in none. */
export type Doubt = { column: string; value: string; count: number };

/** The first rows of a file as they stand in it, to point at the headings. */
export type Lines = readonly (readonly string[])[];

export type ShownColumn = Column & {
  /** During a trial: a new column, or one that goes. */
  state?: "fresh" | "gone";
  /** During a trial: the heading it had. */
  was?: string;
};

export type Shown = {
  version: number;
  columns: readonly ShownColumn[];
  /** Rows to scroll through, after searching. */
  rows: number;
  /** The table after all its steps. */
  size: { rows: number; columns: number };
  /** The table as it was opened. */
  opened: { rows: number; columns: number };
  /** What each step did. Null for a step that is switched off. */
  outcomes: readonly (Summary | null)[];
  trial: (Summary & { doubts: readonly Doubt[]; unreadable: readonly Doubt[] }) | null;
  found: Found;
  lines: Lines;
};

/** Why a cell has a stain. */
export type Stain = "spaces" | "letters" | "spelling" | "lost" | "stray" | "doubtful" | "unread";
export type ShownRow = {
  /** The place of the row in the opened file. */
  id: number;
  cells: readonly string[];
  /** During a trial: the texts before it, by place. */
  was?: Readonly<Record<number, string>>;
  stains?: Readonly<Record<number, Stain>>;
  /** Goes in this trial, or says the same as a row above. */
  state?: "gone" | "double";
};

export type Report = { version: number; profiles: readonly Profile[]; findings: readonly Finding[] };

/** What came out of one file of many. */
export type Washed = {
  rows: { before: number; after: number };
  columns: { before: number; after: number };
  corner: { before: Corner; after: Corner };
  tally: readonly { kind: Job["kind"]; changed: number; unit: Outcome["unit"] }[];
  /** Headings the programme looked for in vain. */
  missing: readonly string[];
};

export type Fault = { problem: ReadProblem | "unexpected"; detail: string };

/** Everything the page can ask for, with the answer it gets. */
export type Calls = {
  open: { in: { slot: Slot; name: string; file: Blob; language: string; columnName: string }; out: { sheets: readonly string[] } };
  /** Null when a newer question came in while the file was still being read. */
  show: { in: Ask; out: Shown | null };
  rows: { in: { version: number; from: number; to: number }; out: readonly ShownRow[] | null };
  ids: { in: { from: number; to: number }; out: readonly number[] };
  values: { in: { column: string; search: string }; out: { values: readonly (readonly [value: string, count: number])[]; all: number } };
  similar: { in: { column: string }; out: readonly Group[] };
  wash: { in: { chosen: readonly string[]; refused: readonly string[]; id: string }; out: readonly Step[] };
  fit: { in: { programme: Programme; id: string }; out: { steps: readonly Step[]; missing: readonly string[] } };
  copy: { in: { from: number; to: number; columns: readonly string[]; headings: boolean }; out: string };
  export: { in: { sheets: readonly { sheet: string; reading: Reading; steps: readonly Step[] }[]; options: ExportOptions; name: string }; out: Blob };
  peek: { in: { sheet: string; reading: Reading; column: string }; out: { columns: readonly (Column & { kind: ColumnKind; samples: readonly string[]; share: number })[]; rows: number } };
  lookup: { in: { sheet: string; reading: Reading; key: string; columns: readonly string[]; id: string; name: string }; out: Lookup };
  /** Washes one file of many. The clean table stays in the machine under `id` until it is forgotten. */
  batch: { in: { id: string; name: string; file: Blob; language: string; columnName: string; programme: Programme | null }; out: Washed };
  take: { in: { id: string; options: ExportOptions }; out: Blob };
  /** Several of them in one archive. */
  bundle: { in: { files: readonly { id: string; name: string }[]; options: ExportOptions }; out: Blob };
  /** All of them under each other in one table. `source` names a column with the file each row is from. */
  gather: { in: { ids: readonly string[]; options: ExportOptions; source: string | null; name: string }; out: { file: Blob; rows: number; columns: number } };
  forget: { in: { ids: readonly string[] }; out: null };
};
export type Slot = "main" | "second";
export type Call = keyof Calls;

export type Request = { [Kind in Call]: { id: number; call: Kind; in: Calls[Kind]["in"] } }[Call];
export type Answer = { id: number; out: unknown } | { id: number; fault: Fault } | { report: Report } | { progress: { version: number; done: number } };

