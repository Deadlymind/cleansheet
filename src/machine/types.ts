/** What the page and the washing machine (the worker) say to each other. */
import type { Read } from "@/engine/changes";
import type { Day } from "@/engine/dates";
import type { ExportOptions, Made } from "@/engine/export";
import type { Finding, FindingKind } from "@/engine/findings";
import type { ColumnKind, Profile } from "@/engine/profile";
import type { Programme } from "@/engine/programme";
import type { Found, Reading, ReadProblem } from "@/engine/read";
import type { Group } from "@/engine/similar";
import type { CheckTest, Job, Lookup, Outcome, Step } from "@/engine/steps";
import type { Column, Corner } from "@/engine/table";

/** The table to show: a sheet, how to read it, and the steps to run over it. */
export type Ask = {
  sheet: string;
  reading: Reading;
  steps: readonly Step[];
  /** A step that is only tried out. It runs after the first `at` steps, and the rest have to wait. Without a step it shows the table at that place. */
  trial: { step: Step | null; at: number } | null;
  search: string;
  /** Only rows that the trial changes. */
  touched: boolean;
};

export type Summary = Pick<Outcome, "unit" | "changed" | "doubtful" | "unread" | "missing" | "problem" | "learnt">;

/** A value that can be read in two ways, or in none. `days` are the days it can stand for. */
export type Doubt = { column: string; value: string; count: number; days?: readonly Day[] };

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
  /** The columns that a trial starts with. Without one, the same as `columns`. */
  before: readonly Column[];
  /** The table after all its steps. */
  size: { rows: number; columns: number };
  /** The table as it was opened. */
  opened: { rows: number; columns: readonly Column[] };
  /** What each step did. Null for a step that is switched off. */
  outcomes: readonly (Summary | null)[];
  /** `size` counts the rows before and after it. */
  trial: (Summary & { size: { before: number; after: number }; /** The most frequent ones of them. `doubtful` and `unread` count all. */ doubts: readonly Doubt[]; unreadable: readonly Doubt[] }) | null;
  found: Found;
  lines: Lines;
};

/** Why a cell has a stain. */
export type Stain = "spaces" | "letters" | "spelling" | "lost" | "stray" | "doubtful" | "unread" | "broken";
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

/** What was found out about the table after all its steps. A trial does not count. */
export type Report = { version: number; columns: readonly Column[]; profiles: readonly Profile[]; findings: readonly Finding[] };

/** What came out of one table of many: a text file, or one worksheet of a workbook. */
export type Washed = {
  /** Empty for a text file. */
  sheet: string;
  /** All worksheets of its file that hold something, and those of them that Excel does not show. */
  sheets: readonly string[];
  hidden: readonly string[];
  /** How it was read. */
  found: Found;
  rows: { before: number; after: number };
  columns: { before: number; after: number };
  corner: { before: Corner; after: Corner };
  tally: readonly { kind: Job["kind"]; changed: number; unit: Outcome["unit"] }[];
  /** Headings the programme looked for in vain. */
  missing: readonly string[];
  /** Rules of the programme that some cells do not keep, with the headings of their columns. */
  broken: readonly { test: CheckTest; columns: readonly string[]; count: number }[];
};

/** A value without a partner in the second table, and the one there that is most likely meant. */
export type Near = { from: string; to: string; count: number; /** Only the way of typing differs. */ sure: boolean };

export type Fault = { problem: ReadProblem | "tooLarge" | "tooSlow" | "unexpected"; detail: string };

/** Everything the page can ask for, with the answer it gets. */
export type Calls = {
  open: { in: { slot: Slot; name: string; file: Blob; language: string; columnName: string }; out: { sheets: readonly string[]; /** Those of them that Excel does not show. */ hidden: readonly string[]; /** The first one that could be read. */ sheet: string } };
  /** Null when a newer question came in while the file was still being read. */
  show: { in: Ask; out: Shown | null };
  rows: { in: { version: number; from: number; to: number }; out: readonly ShownRow[] | null };
  ids: { in: { from: number; to: number }; out: readonly number[] };
  /** The texts of the opened file for rows and columns named by their ids. Null for a column that is not in it. */
  origin: { in: { rows: readonly number[]; columns: readonly string[] }; out: readonly (readonly (string | null)[])[] };
  /** `at` asks for the table before the step with this place in the list. Null is the table after all of them. */
  values: { in: { column: string; search: string; at: number | null }; out: { values: readonly (readonly [value: string, count: number])[]; all: number } };
  similar: { in: { column: string; at: number | null }; out: readonly Group[] };
  /** The next cell below `after` with this stain, from the top again when there is none left. */
  seek: { in: { stain: Stain; column: string | null; after: number }; out: { row: number; column: number } | null };
  /** With `kinds`, only findings of these kinds are washed. */
  wash: { in: { chosen: readonly string[]; refused: readonly string[]; kinds: readonly FindingKind[] | null; id: string }; out: readonly Step[] };
  fit: { in: { programme: Programme; id: string }; out: { steps: readonly Step[]; missing: readonly string[] } };
  copy: { in: { from: number; to: number; columns: readonly string[]; headings: boolean }; out: string };
  export: { in: { sheets: readonly SheetSteps[]; options: ExportOptions; name: string }; out: Made };
  /** A list of everything the steps have done to one sheet. `names` and `headings` are in the visitor's language. */
  changes: { in: SheetSteps & { names: readonly string[]; headings: readonly string[]; read: Read; options: ExportOptions; name: string }; out: Made & { lines: number } };
  peek: { in: { sheet: string; reading: Reading; column: string; at: number | null }; out: { columns: readonly (Column & { kind: ColumnKind; samples: readonly string[]; share: number })[]; rows: number } };
  lookup: { in: { sheet: string; reading: Reading; key: string; columns: readonly string[]; id: string; name: string }; out: Lookup };
  /** Values of a column that the look-up table `id` does not have, but spells in another way. */
  matches: { in: { column: string; at: number | null; id: string; loose: boolean }; out: readonly Near[] };
  /**
   * Washes one table of many. The clean one stays in the machine under `id` until it is forgotten.
   * `book` names the file, so that a workbook is not opened again for every worksheet. Without a `sheet` it takes the first.
   */
  batch: { in: { id: string; book: string; sheet: string | null; name: string; file: Blob; language: string; columnName: string; programme: Programme | null }; out: Washed };
  /** Several tables only go into one file when it is a workbook. */
  take: { in: { ids: readonly string[]; options: ExportOptions }; out: Made };
  /** Several files in one archive. */
  bundle: { in: { files: readonly { ids: readonly string[]; name: string }[]; options: ExportOptions }; out: Made };
  /** All tables under each other in one. `source` names a column with the file each row is from. */
  gather: { in: { ids: readonly string[]; options: ExportOptions; source: string | null; name: string }; out: Made & { rows: number; columns: number } };
  forget: { in: { ids: readonly string[] }; out: null };
};
/** One sheet of the open file with everything that is done to it. */
export type SheetSteps = { sheet: string; reading: Reading; steps: readonly Step[] };
export type Slot = "main" | "second";
export type Call = keyof Calls;

export type Request = { [Kind in Call]: { id: number; call: Kind; in: Calls[Kind]["in"] } }[Call];
export type Answer = { id: number; out: unknown } | { id: number; fault: Fault } | { report: Report } | { progress: { version: number; done: number } };

