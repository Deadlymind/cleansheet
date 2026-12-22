/**
 * A programme is a list of steps that fits other files: it finds its columns by their headings.
 * It can be kept on the device or passed on as a small file.
 */
import { dateFormats } from "./dates";
import { keyOf } from "./similar";
import { isByHand, type Job, type Learnt, type Lookup, type Step, type StepKind } from "./steps";
import type { Column, Columns, Table } from "./table";

export type Programme = {
  id: string;
  name: string;
  /** The columns of the opened file that the steps mention, with their headings. */
  columns: readonly Column[];
  steps: readonly Step[];
};

/** The columns a job works on, by id. "all" mentions none. */
export function columnsOf(job: Job): readonly string[] {
  switch (job.kind) {
    case "blankRows":
    case "blankColumns":
    case "rows":
      return [];
    case "merge":
    case "filter":
    case "rename":
    case "move":
    case "split":
    case "lookup":
      return [job.column];
    case "sort":
      return job.by.map(({ column }) => column);
    case "layout":
      return [...job.columns.map(({ id }) => id), ...job.dropped];
    case "edit":
      return [...new Set(job.cells.map(({ column }) => column))];
    default:
      return job.columns === "all" ? [] : job.columns;
  }
}

/** The same step for a table whose columns have other ids. */
export function withColumns(step: Step, idOf: (id: string) => string): Step {
  switch (step.kind) {
    case "blankRows":
    case "blankColumns":
    case "rows":
      return step;
    case "merge":
    case "filter":
    case "rename":
    case "move":
    case "split":
    case "lookup":
      return { ...step, column: idOf(step.column) };
    case "sort":
      return { ...step, by: step.by.map((key) => ({ ...key, column: idOf(key.column) })) };
    case "layout":
      return { ...step, columns: step.columns.map(({ id, name }) => ({ id: idOf(id), name })), dropped: step.dropped.map(idOf) };
    case "edit":
      return { ...step, cells: step.cells.map((cell) => ({ ...cell, column: idOf(cell.column) })) };
    case "phones":
    case "dates":
    case "numbers":
    case "drop":
    case "join":
      return { ...step, columns: step.columns.map(idOf) };
    default:
      return { ...step, columns: step.columns === "all" ? "all" : step.columns.map(idOf) };
  }
}

/**
 * A step takes along what this file has taught about it. The list of April may hold nothing but dates like
 * 04/03, and then only the programme knows that the month comes first.
 */
export function knowing(step: Step, learnt: Learnt | undefined): Step {
  if (step.kind === "dates" && step.order === "auto" && (learnt === "day" || learnt === "month")) return { ...step, usual: learnt };
  if (step.kind === "numbers" && step.reading === "auto" && (learnt === "." || learnt === ",")) return { ...step, usual: learnt };
  return step;
}

/** Keeps the steps for other files. What was changed by hand stays behind. */
export function makeProgramme(id: string, name: string, steps: readonly Step[], opened: readonly Column[]): Programme {
  const kept = steps.filter((step) => !step.off && !isByHand(step));
  const used = new Set(kept.flatMap(columnsOf));
  return { id, name, columns: opened.filter((column) => used.has(column.id)), steps: kept };
}

/**
 * Fits a programme to a table. A heading matches when only capitals, spaces and punctuation differ.
 * `newId` names the steps, so that the same programme can run twice on one table.
 */
export function fitProgramme({ columns, steps }: Pick<Programme, "columns" | "steps">, table: Pick<Table, "columns">, newId?: () => string): { steps: Step[]; missing: string[] } {
  const found = new Map<string, string>();
  const taken = new Set<string>();
  const missing: string[] = [];
  const match = (test: (heading: string, wanted: string) => boolean) => {
    for (const { id, name } of columns) {
      if (found.has(id)) continue;
      const hit = table.columns.find((column) => !taken.has(column.id) && test(column.name, name));
      if (!hit) continue;
      found.set(id, hit.id);
      taken.add(hit.id);
    }
  };
  match((heading, wanted) => heading === wanted);
  match((heading, wanted) => keyOf(heading) !== "" && keyOf(heading) === keyOf(wanted));
  for (const { id, name } of columns) if (!found.has(id)) missing.push(name);
  // A column that is not there gets an id no table has, so that its steps are skipped and say so.
  const known = new Set(columns.map(({ id }) => id));
  const renamed = new Map(steps.map(({ id }) => [id, newId?.() ?? id]));
  const idOf = (id: string) => {
    const direct = found.get(id) ?? (known.has(id) ? `missing:${id}` : undefined);
    if (direct) return direct;
    // Columns made by a step carry the name of that step.
    const [, step, place] = /^(.+)\.(\d+)$/.exec(id) ?? [];
    return step && renamed.has(step) ? `${renamed.get(step)}.${place}` : id;
  };
  return { steps: steps.map((step) => ({ ...withColumns(step, idOf), id: renamed.get(step.id) ?? step.id })), missing };
}

/* Reading a programme or a draft from outside: every part is checked before it is used. */

type Bag = Record<string, unknown>;
const isBag = (value: unknown): value is Bag => typeof value === "object" && value !== null && !Array.isArray(value);
class Refused extends Error {}
const refuse = (): never => {
  throw new Refused();
};
const text = (value: unknown, most = 10_000): string => (typeof value === "string" && value.length <= most ? value : refuse());
const flag = (value: unknown): boolean => (typeof value === "boolean" ? value : refuse());
const whole = (value: unknown, least: number, most: number): number => (typeof value === "number" && Number.isInteger(value) && value >= least && value <= most ? value : refuse());
const list = <T>(value: unknown, read: (entry: unknown) => T, most = 100_000): T[] => (Array.isArray(value) && value.length <= most ? value.map(read) : refuse());
const texts = (value: unknown, most?: number): string[] => list(value, (entry) => text(entry), most);
const bag = (value: unknown): Bag => (isBag(value) ? value : refuse());
function one<const T extends string>(value: unknown, options: readonly T[]): T {
  return options.find((option) => option === value) ?? refuse();
}
const columnList = (value: unknown): Columns => (value === "all" ? "all" : texts(value, 5000));
const column = (value: unknown): Column => {
  const { id, name } = bag(value);
  return { id: text(id, 200), name: text(name) };
};
const lookup = (value: unknown): Lookup => {
  const { id, name, key, keys, columns } = bag(value);
  return {
    id: text(id, 200),
    name: text(name),
    key: text(key),
    keys: texts(keys, 2_000_000),
    columns: list(columns, (entry) => ({ name: text(bag(entry).name), values: texts(bag(entry).values, 2_000_000) }), 500),
  };
};

const readers: { [Kind in StepKind]: (from: Bag) => Omit<Extract<Job, { kind: Kind }>, "kind"> } = {
  letters: (from) => ({ columns: columnList(from.columns) }),
  spaces: (from) => ({ columns: columnList(from.columns), repeated: flag(from.repeated), breaks: flag(from.breaks), invisible: flag(from.invisible) }),
  fillers: (from) => ({ columns: columnList(from.columns), words: texts(from.words, 500) }),
  blankRows: () => ({}),
  blankColumns: () => ({}),
  doubles: (from) => ({ columns: columnList(from.columns), ignoreCase: flag(from.ignoreCase), ignoreSpaces: flag(from.ignoreSpaces), keep: one(from.keep, ["first", "last", "fullest"]) }),
  case: (from) => ({ columns: columnList(from.columns), mode: one(from.mode, ["upper", "lower", "title", "sentence"]), onlyFlat: flag(from.onlyFlat) }),
  phones: (from) => ({
    columns: texts(from.columns, 5000),
    style: one(from.style, ["world", "digits"]),
    home: text(from.home, 4).replace(/\D/g, ""),
    codes: texts(from.codes, 300).map((code) => code.replace(/\D/g, "").slice(0, 4)),
    bareLength: whole(from.bareLength, 0, 15),
    addZero: flag(from.addZero),
    keepPlus: flag(from.keepPlus),
    dropExtension: flag(from.dropExtension),
  }),
  dates: (from) => ({ columns: texts(from.columns, 5000), order: one(from.order, ["auto", "day", "month"]), ...(from.usual !== undefined && { usual: one(from.usual, ["day", "month"]) }), format: one(from.format, dateFormats), language: /^[a-z]{2}$/.test(text(from.language, 8)) ? text(from.language) : "en", keepTime: flag(from.keepTime) }),
  numbers: (from) => ({
    columns: texts(from.columns, 5000),
    reading: one(from.reading, ["auto", ".", ","]),
    ...(from.usual !== undefined && { usual: one(from.usual, [".", ","]) }),
    decimal: one(from.decimal, [".", ","]),
    thousands: one(from.thousands, ["", ",", ".", " ", "'"]),
    places: from.places === null ? null : whole(from.places, 0, 10),
    units: flag(from.units),
  }),
  merge: (from) => ({ column: text(from.column, 200), groups: list(from.groups, (entry) => ({ to: text(bag(entry).to), from: texts(bag(entry).from) })), loose: flag(from.loose) }),
  replace: (from) => ({ columns: columnList(from.columns), find: text(from.find), replace: text(from.replace), matchCase: flag(from.matchCase), wholeCell: flag(from.wholeCell), pattern: flag(from.pattern) }),
  fill: (from) => ({ columns: columnList(from.columns), from: one(from.from, ["above", "below", "text"]), text: text(from.text) }),
  filter: (from) => ({
    column: text(from.column, 200),
    test: one(from.test, ["inList", "equals", "notEquals", "contains", "notContains", "startsWith", "endsWith", "isEmpty", "isNotEmpty", "greaterThan", "lessThan"]),
    value: text(from.value),
    values: texts(from.values),
    matchCase: flag(from.matchCase),
    keep: flag(from.keep),
  }),
  sort: (from) => ({ by: list(from.by, (entry) => ({ column: text(bag(entry).column, 200), down: flag(bag(entry).down) }), 20) }),
  rename: (from) => ({ column: text(from.column, 200), name: text(from.name) }),
  move: (from) => ({ column: text(from.column, 200), to: whole(from.to, 0, 20_000) }),
  drop: (from) => ({ columns: texts(from.columns, 20_000) }),
  layout: (from) => ({ columns: list(from.columns, column, 20_000), dropped: texts(from.dropped, 20_000) }),
  split: (from) => ({ column: text(from.column, 200), by: text(from.by, 100), at: one(from.at, ["every", "first", "last"]), names: texts(from.names, 50), keep: flag(from.keep) }),
  join: (from) => ({ columns: texts(from.columns, 5000), by: text(from.by, 100), name: text(from.name), keep: flag(from.keep) }),
  lookup: (from) => ({ column: text(from.column, 200), table: lookup(from.table), loose: flag(from.loose), otherwise: text(from.otherwise) }),
  edit: (from) => ({ cells: list(from.cells, (entry) => ({ row: whole(bag(entry).row, 0, 1e9), column: text(bag(entry).column, 200), value: text(bag(entry).value, 1_000_000) }), 1_000_000) }),
  rows: (from) => ({ drop: list(from.drop, (entry) => whole(entry, 0, 1e9), 10_000_000) }),
};

function step(value: unknown): Step {
  const from = bag(value);
  const kind = one(from.kind, Object.keys(readers) as StepKind[]);
  return { id: text(from.id, 200), ...(from.off === true && { off: true }), kind, ...readers[kind](from) } as Step;
}

/** Steps from a stored draft, or null when they are not what this version writes. */
export function readSteps(value: unknown): Step[] | null {
  try {
    return list(value, step, 5000);
  } catch (error) {
    if (error instanceof Refused) return null;
    throw error;
  }
}

/** A programme from outside, or null when it is not one. */
export function readProgramme(value: unknown): Programme | null {
  try {
    const from = bag(value);
    const steps = list(from.steps, step, 5000).filter((entry) => !isByHand(entry));
    return { id: text(from.id, 200), name: text(from.name, 200), columns: list(from.columns, column, 20_000), steps };
  } catch (error) {
    if (error instanceof Refused) return null;
    throw error;
  }
}

const mark = "cleansheet programme";
/** The programme as a file to pass on. */
export const writeProgramme = (programme: Programme): string => `${JSON.stringify({ type: mark, version: 1, ...programme }, null, 2)}\n`;
/** Reads a file written by `writeProgramme`. */
export function openProgramme(file: string): Programme | null {
  let value: unknown;
  try {
    value = JSON.parse(file.replace(/^\ufeff/, ""));
  } catch {
    return null;
  }
  return isBag(value) && value.type === mark ? readProgramme(value) : null;
}
