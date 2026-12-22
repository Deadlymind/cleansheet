/**
 * The steps of a wash. A step is plain data, so it can be stored, sent and run on the next file.
 * `run` does the work and counts it in one go: the number in the list, the marks in the grid,
 * the preview and the result all come from here and cannot disagree.
 */
import { agreedOrder, type DateEvidence, type DateFormat, type DayOrder, readDate, dayNumber, settle, weighDate, writeDate } from "./dates";
import { mendLetters } from "./letters";
import { agreedDecimal, type NumberEvidence, type NumberFormat, readNumber, toNumber, weighNumber, writeNumber } from "./numbers";
import { cleanPhone, type PhoneOptions } from "./phones";
import { merger } from "./similar";
import { type CaseMode, changeCase, type SpaceOptions, trimSpaces } from "./spaces";
import { type Cells, type Column, type Columns, countValues, isBlank, placeOf, placesOf, type Table, take, uniqueNames, unseen, withCells, without } from "./table";

export type FilterTest = "inList" | "equals" | "notEquals" | "contains" | "notContains" | "startsWith" | "endsWith" | "isEmpty" | "isNotEmpty" | "greaterThan" | "lessThan" | "notBefore" | "before";
export type SplitAt = "every" | "first" | "last";
export type SortKey = { column: string; down: boolean };
export type CellEdit = { row: number; column: string; value: string };
/** The part of a second table that a look-up needs. */
export type Lookup = { id: string; name: string; key: string; keys: Cells; columns: readonly { name: string; values: Cells }[] };

type Kinds = {
  letters: { columns: Columns };
  spaces: { columns: Columns } & SpaceOptions;
  fillers: { columns: Columns; words: readonly string[] };
  blankRows: object;
  blankColumns: object;
  doubles: { columns: Columns; ignoreCase: boolean; ignoreSpaces: boolean; keep: "first" | "last" | "fullest" };
  case: { columns: Columns; mode: CaseMode; onlyFlat: boolean };
  phones: { columns: readonly string[] } & PhoneOptions;
  /** `usual` settles dates and numbers that can be read in two ways when the table gives no answer. */
  dates: { columns: readonly string[]; order: DayOrder; usual?: "day" | "month"; format: DateFormat; language: string; keepTime: boolean };
  numbers: { columns: readonly string[]; usual?: "." | "," } & NumberFormat;
  merge: { column: string; groups: readonly { to: string; from: readonly string[] }[]; loose: boolean };
  replace: { columns: Columns; find: string; replace: string; matchCase: boolean; wholeCell: boolean; pattern: boolean };
  fill: { columns: Columns; from: "above" | "below" | "text"; text: string };
  filter: { column: string; test: FilterTest; value: string; values: readonly string[]; matchCase: boolean; keep: boolean };
  sort: { by: readonly SortKey[] };
  rename: { column: string; name: string };
  move: { column: string; to: number };
  drop: { columns: readonly string[] };
  layout: { columns: readonly Column[]; dropped: readonly string[] };
  split: { column: string; by: string; at: SplitAt; names: readonly string[]; keep: boolean };
  join: { columns: readonly string[]; by: string; name: string; keep: boolean };
  lookup: { column: string; table: Lookup; loose: boolean; otherwise: string };
  edit: { cells: readonly CellEdit[] };
  rows: { drop: readonly number[] };
};
export type StepKind = keyof Kinds;
/** What a step does, without its place in a list. */
export type Job = { [Kind in StepKind]: { kind: Kind } & Kinds[Kind] }[StepKind];
export type JobOf<Kind extends StepKind> = Extract<Job, { kind: Kind }>;
/** A job in a list. `off` leaves it out without forgetting it. */
export type Step = { id: string; off?: boolean } & Job;

export type Unit = "cells" | "rows" | "columns";
export type Learnt = "day" | "month" | "." | ",";
export type Outcome = {
  table: Table;
  unit: Unit;
  /** How many cells, rows or columns the step changed. */
  changed: number;
  /** 1 for each row of the table before the step that is gone after it. */
  gone?: Uint8Array;
  /** The rows stand in another order. */
  moved?: boolean;
  /** Cells that were left alone because they can be read in two ways. For a look-up: rows with more than one match. For a filter: rows that stay because of it. */
  doubtful: number;
  /** Cells that were left alone because they could not be read at all. For a look-up: rows without a match. */
  unread: number;
  /** Columns the step wanted and the table does not have. */
  missing: readonly string[];
  /** For steps that have to understand a cell: the values they left alone, by column. */
  left?: ReadonlyMap<string, Left>;
  /** What the clear dates or numbers agree on: which comes first, day or month, or which sign stands before decimals. */
  learnt?: Learnt;
  problem?: "noColumn" | "lastColumn" | "badPattern" | "nothingToFind";
};

/** Values a step left alone, with how often they occur. */
export type Left = { doubtful: ReadonlyMap<string, number>; unread: ReadonlyMap<string, number> };

const outcome = (table: Table, unit: Unit, changed: number, more: Partial<Outcome> = {}): Outcome => ({ table, unit, changed, doubtful: 0, unread: 0, missing: [], ...more });

/** Runs `change` over the chosen cells and copies only the columns in which something changed. */
function mapCells(table: Table, columns: Columns, change: (value: string) => string, headings = false): Outcome {
  const { places, missing } = placesOf(table, columns);
  const next = new Map<number, Cells>();
  let changed = 0;
  let names = table.columns;
  if (headings) {
    const wanted = new Set(places);
    const written = uniqueNames(table.columns.map(({ name }, place) => (wanted.has(place) ? change(name) : name)));
    changed = written.filter((name, place) => name !== table.columns[place].name).length;
    if (changed) names = table.columns.map((column, place) => (written[place] === column.name ? column : { id: column.id, name: written[place] }));
  }
  for (const place of places) {
    const before = table.cells[place];
    let after: string[] | undefined;
    for (let row = 0; row < before.length; row += 1) {
      const value = change(before[row]);
      if (value === before[row]) continue;
      after ??= before.slice();
      after[row] = value;
      changed += 1;
    }
    if (after) next.set(place, after);
  }
  const done = names === table.columns ? table : { ...table, columns: names };
  return outcome(next.size ? withCells(done, next) : done, "cells", changed, { missing, problem: places.length ? undefined : "noColumn" });
}

/** Columns that disagree have nothing to tell. */
const alike = (all: ReadonlySet<Learnt>): Learnt | undefined => (all.size === 1 ? [...all][0] : undefined);

/** What a step makes of a cell it can read in two ways: nothing, until somebody decides. */
const open = { doubtful: true } as const;

/** For steps that have to understand a cell: `read` gets every different value of a column once. */
function translate(table: Table, columns: Columns, prepare: (values: ReadonlyMap<string, number>) => (value: string) => string | typeof open | null): Outcome {
  const { places, missing } = placesOf(table, columns);
  const next = new Map<number, Cells>();
  const left = new Map<string, Left>();
  let changed = 0;
  let doubtful = 0;
  let unread = 0;
  for (const place of places) {
    const before = table.cells[place];
    const counts = countValues(before);
    const read = prepare(counts);
    const known = new Map<string, string>();
    const alone = { doubtful: new Map<string, number>(), unread: new Map<string, number>() };
    left.set(table.columns[place].id, alone);
    for (const [value, count] of counts) {
      if (isBlank(value)) continue;
      const written = read(value);
      if (written === null) {
        unread += count;
        alone.unread.set(value, count);
      } else if (typeof written === "object") {
        doubtful += count;
        alone.doubtful.set(value, count);
      } else if (written !== value) {
        known.set(value, written);
        changed += count;
      }
    }
    if (known.size) next.set(place, before.map((value) => known.get(value) ?? value));
  }
  return outcome(next.size ? withCells(table, next) : table, "cells", changed, { doubtful, unread, missing, left, problem: places.length ? undefined : "noColumn" });
}

/** Rows picked out of a table: 1 for each of them, and how many there are. */
export type Picked = { gone: Uint8Array; count: number };
function pickRows(table: Table, goes: (row: number) => boolean): Picked {
  const gone = new Uint8Array(table.rows.length);
  let count = 0;
  for (let row = 0; row < gone.length; row += 1) {
    if (!goes(row)) continue;
    gone[row] = 1;
    count += 1;
  }
  return { gone, count };
}
/** The table without the picked rows. */
const drop = (table: Table, { gone, count }: Picked, more: Partial<Outcome> = {}): Outcome =>
  count ? outcome(without(table, gone), "rows", count, { gone, ...more }) : outcome(table, "rows", 0, more);

/** The table with only these columns, in this order and with these names. */
const arrange = (table: Table, order: readonly number[], names?: readonly string[]): Table => ({
  columns: order.map((place, index) => (names && names[index] !== table.columns[place].name ? { id: table.columns[place].id, name: names[index] } : table.columns[place])),
  cells: order.map((place) => table.cells[place]),
  rows: table.rows,
});

const isBlankRow = (table: Table, row: number): boolean => table.cells.every((column) => isBlank(column[row]));
export const findBlankRows = (table: Table): Picked => pickRows(table, (row) => isBlankRow(table, row));

const evenSpaces = (value: string): string => value.replace(unseen, "").trim().replace(/\s+/g, " ");

/** Finds rows that say the same as another one. Rows with nothing in the compared columns are never doubles. */
export function findDoubles(table: Table, { columns, ignoreCase, ignoreSpaces, keep }: Omit<JobOf<"doubles">, "kind">): Picked {
  const { places } = placesOf(table, columns);
  const size = table.rows.length;
  const gone = new Uint8Array(size);
  // Rows start in one group and each column splits the groups further. A row that is alone in its
  // group has no double, so after a column or two only few rows are left to compare.
  let open = places.length ? Int32Array.from({ length: size }, (_, row) => row) : new Int32Array();
  let group = new Int32Array(open.length);
  const filled = new Uint8Array(size);
  for (const place of places) {
    const cells = table.cells[place];
    const codes = new Map<string, number>();
    const even = new Map<string, number>();
    const codeOf = (value: string): number => {
      let code = codes.get(value);
      if (code === undefined) {
        const spaced = ignoreSpaces ? evenSpaces(value) : value;
        const same = isBlank(value) ? "" : ignoreCase ? spaced.toLowerCase() : spaced;
        code = even.get(same) ?? even.size;
        even.set(same, code);
        codes.set(value, code);
      }
      return code;
    };
    const split = new Map<number, number>();
    const members: number[] = [];
    const next = group.map((before, index) => {
      const value = cells[open[index]];
      if (!isBlank(value)) filled[open[index]] = 1;
      const pair = before * (size + 1) + codeOf(value);
      let now = split.get(pair);
      if (now === undefined) {
        now = members.length;
        split.set(pair, now);
        members.push(0);
      }
      members[now] += 1;
      return now;
    });
    open = open.filter((_, index) => members[next[index]] > 1);
    group = next.filter((now) => members[now] > 1);
  }
  const kept = new Map<number, number>();
  let count = 0;
  const fullness = (row: number) => table.cells.reduce((sum, column) => sum + (isBlank(column[row]) ? 0 : 1), 0);
  open.forEach((row, index) => {
    if (!filled[row]) return;
    const other = kept.get(group[index]);
    if (other === undefined) {
      kept.set(group[index], row);
      return;
    }
    count += 1;
    if (keep === "last" || (keep === "fullest" && fullness(row) > fullness(other))) {
      gone[other] = 1;
      kept.set(group[index], row);
    } else gone[row] = 1;
  });
  return { gone, count };
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The pattern to search with, or null when it is not a valid one. */
export function finder({ find, matchCase, wholeCell, pattern }: Pick<JobOf<"replace">, "find" | "matchCase" | "wholeCell" | "pattern">): RegExp | null {
  const source = pattern ? find : escaped(find);
  const body = wholeCell ? `^(?:${source})$` : source;
  const flags = matchCase ? "g" : "gi";
  for (const more of ["u", ""]) {
    try {
      return new RegExp(body, flags + more);
    } catch {
      // The u flag refuses escapes such as \- and \@ that are fine in an ordinary pattern.
      if (!pattern) return null;
    }
  }
  return null;
}

function replace(table: Table, job: JobOf<"replace">): Outcome {
  if (job.find === "") return job.wholeCell ? mapCells(table, job.columns, (value) => (isBlank(value) ? job.replace : value)) : outcome(table, "cells", 0, { problem: "nothingToFind" });
  const search = finder(job);
  if (!search) return outcome(table, "cells", 0, { problem: "badPattern" });
  const text = job.pattern ? job.replace : job.replace.replace(/\$/g, "$$$$");
  return mapCells(table, job.columns, (value) => value.replace(search, text));
}

/** Which comes first in a column, day or month: what all its clear dates agree on. */
function orderIn(counts: ReadonlyMap<string, number>): "day" | "month" | null {
  const evidence: DateEvidence = { dayFirst: 0, monthFirst: 0 };
  for (const [value, count] of counts) weighDate(value, count, evidence);
  return agreedOrder(evidence);
}

type Tester = { passes: (value: string) => boolean; /** The cells nobody can be sure about. */ left?: Left };

/** Compares the dates of a column with one day. Only a date whose two readings lie on different sides of it is in doubt. */
function dayTester({ test, value: day }: Pick<JobOf<"filter">, "test" | "value">, cells: Cells): Tester | null {
  const limit = readDate(day);
  if (!limit?.sure) return null;
  const from = dayNumber(limit);
  const counts = countValues(cells);
  const agreed = orderIn(counts);
  const good = new Set<string>();
  const left = { doubtful: new Map<string, number>(), unread: new Map<string, number>() };
  for (const [value, count] of counts) {
    if (isBlank(value)) continue;
    const read = readDate(value, true);
    if (!read) {
      left.unread.set(value, count);
      continue;
    }
    const orders: readonly ("day" | "month")[] = agreed ? [agreed] : ["day", "month"];
    const passes = orders.map((order) => dayNumber(settle(read, order)) >= from === (test === "notBefore"));
    if (passes.every(Boolean)) good.add(value);
    else if (passes.some(Boolean)) left.doubtful.set(value, count);
  }
  return { passes: (value) => good.has(value), left };
}

/** Tells for each cell of a column whether it passes. Null when there is nothing to compare with. */
function tester(job: JobOf<"filter">, cells: Cells): Tester | null {
  return job.test === "notBefore" || job.test === "before" ? dayTester(job, cells) : { passes: textTester(job, job.test) };
}
function textTester(job: JobOf<"filter">, test: Exclude<FilterTest, "notBefore" | "before">): (value: string) => boolean {
  const even = (value: string) => (job.matchCase ? value : value.toLowerCase());
  const target = even(job.value);
  const bare = target.trim();
  const limit = toNumber(job.value);
  const list = new Set(job.values);
  switch (test) {
    case "inList":
      return (value) => list.has(value);
    case "equals":
      return (value) => even(value).trim() === bare;
    case "notEquals":
      return (value) => even(value).trim() !== bare;
    case "contains":
      return (value) => even(value).includes(target);
    case "notContains":
      return (value) => !even(value).includes(target);
    case "startsWith":
      return (value) => even(value).trimStart().startsWith(target);
    case "endsWith":
      return (value) => even(value).trimEnd().endsWith(target);
    case "isEmpty":
      return isBlank;
    case "isNotEmpty":
      return (value) => !isBlank(value);
    case "greaterThan":
    case "lessThan": {
      const sign = test === "greaterThan" ? 1 : -1;
      return (value) => {
        const number = toNumber(value);
        return number !== null && limit !== null && (number - limit) * sign > 0;
      };
    }
  }
}

/** Compares texts the way people sort them: item 2 before item 10, capitals and accents aside. */
const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** What to sort a column by: dates by day when it holds dates, otherwise numbers first, then texts. */
function sorter(cells: Cells): (value: string) => number | string {
  let dates = 0;
  let filled = 0;
  const step = Math.max(1, Math.floor(cells.length / 400));
  for (let row = 0; row < cells.length; row += step) {
    if (isBlank(cells[row])) continue;
    filled += 1;
    if (readDate(cells[row])) dates += 1;
  }
  if (filled && dates / filled >= 0.8) {
    const order = orderIn(countValues(cells)) ?? "day";
    return (value) => {
      const read = readDate(value, true);
      return read ? dayNumber(settle(read, order)) + (read.time ? Number(read.time.replace(/\D/g, "").padEnd(6, "0")) / 1e6 : 0) : value;
    };
  }
  return (value) => toNumber(value) ?? value;
}

function sort(table: Table, { by }: JobOf<"sort">): Outcome {
  const missing = by.map(({ column }) => column).filter((id) => placeOf(table, id) < 0);
  const keys = by.flatMap(({ column, down }) => {
    const cells = table.cells[placeOf(table, column)];
    if (!cells) return [];
    const read = sorter(cells);
    return [{ sign: down ? -1 : 1, values: cells.map((value) => (isBlank(value) ? null : read(value))) }];
  });
  if (!keys.length) return outcome(table, "rows", 0, { missing, problem: "noColumn" });
  const order = table.rows.map((_, row) => row);
  order.sort((a, b) => {
    for (const { sign, values } of keys) {
      const [x, y] = [values[a], values[b]];
      if (x === y) continue;
      // Empty cells go last, whichever way the rest is sorted.
      if (x === null) return 1;
      if (y === null) return -1;
      const difference = typeof x === "number" ? (typeof y === "number" ? x - y : -1) : typeof y === "number" ? 1 : natural.compare(x, y);
      if (difference) return difference * sign;
    }
    return a - b;
  });
  const changed = order.reduce((sum, row, index) => sum + (row === index ? 0 : 1), 0);
  return changed ? outcome(take(table, order), "rows", changed, { moved: true, missing }) : outcome(table, "rows", 0, { missing });
}

function layout(table: Table, { columns, dropped }: JobOf<"layout">): Outcome {
  const gone = new Set(dropped);
  const listed = columns.filter(({ id }) => placeOf(table, id) >= 0);
  const known = new Set(listed.map(({ id }) => id));
  // Columns the layout has never heard of stay, at the end. That happens with the next file.
  const kept = [...listed, ...table.columns.filter(({ id }) => !known.has(id) && !gone.has(id))];
  if (!kept.length) return outcome(table, "columns", 0, { problem: "lastColumn" });
  const order = kept.map(({ id }) => placeOf(table, id));
  const names = uniqueNames(kept.map(({ name }, index) => name.trim() || table.columns[order[index]].name));
  const renamed = order.filter((place, index) => table.columns[place].name !== names[index]).length;
  const reordered = order.some((place, index) => index > 0 && place < order[index - 1]) ? 1 : 0;
  const lost = table.columns.length - order.length;
  const missing = columns.filter(({ id }) => placeOf(table, id) < 0).map(({ id }) => id);
  return lost + renamed + reordered ? outcome(arrange(table, order, names), "columns", lost + renamed + reordered, { missing }) : outcome(table, "columns", 0, { missing });
}

/** Cuts a text at its separator. Never loses anything: what does not fit stays in the last part. */
export function cut(value: string, by: string, at: SplitAt, most: number): string[] {
  const text = value.trim();
  if (text === "") return [];
  if (by === "") return [text];
  // Any run of spaces counts as one space.
  const parts = by === " " ? text.split(/\s+/) : text.split(by);
  const glue = by;
  if (at === "last" && parts.length > 2) return [parts.slice(0, -1).join(glue), parts[parts.length - 1]].map((part) => part.trim());
  const limit = at === "every" ? most : 2;
  return (parts.length > limit ? [...parts.slice(0, limit - 1), parts.slice(limit - 1).join(glue)] : parts).map((part) => part.trim());
}

function split(table: Table, job: Step & JobOf<"split">): Outcome {
  const place = placeOf(table, job.column);
  if (place < 0) return outcome(table, "columns", 0, { missing: [job.column], problem: "noColumn" });
  if (job.by === "" || !job.names.length) return outcome(table, "columns", 0, { problem: "nothingToFind" });
  const fresh = job.names.map(() => new Array<string>(table.rows.length).fill(""));
  table.cells[place].forEach((value, row) => {
    cut(value, job.by, job.at, fresh.length).forEach((part, index) => {
      if (index < fresh.length) fresh[index][row] = part;
    });
  });
  return insert(table, job.keep ? [] : [place], place + (job.keep ? 1 : 0), job.names.map((name, index) => ({ id: `${job.id}.${index}`, name, cells: fresh[index] })));
}

function join(table: Table, job: Step & JobOf<"join">): Outcome {
  const places = job.columns.map((id) => placeOf(table, id));
  const missing = job.columns.filter((_, index) => places[index] < 0);
  const found = places.filter((place) => place >= 0);
  if (!found.length) return outcome(table, "columns", 0, { missing, problem: "noColumn" });
  const cells = table.rows.map((_, row) =>
    found
      .map((place) => table.cells[place][row].trim())
      .filter((value) => !isBlank(value))
      .join(job.by),
  );
  const at = job.keep ? Math.max(...found) + 1 : Math.min(...found);
  return { ...insert(table, job.keep ? [] : found, at, [{ id: `${job.id}.0`, name: job.name, cells }]), missing };
}

const evenKey = (value: string): string => evenSpaces(value).toLowerCase();

function lookup(table: Table, job: Step & JobOf<"lookup">): Outcome {
  const place = placeOf(table, job.column);
  if (place < 0) return outcome(table, "columns", 0, { missing: [job.column], problem: "noColumn" });
  const even = job.loose ? evenKey : (value: string) => value;
  const at = new Map<string, number>();
  const repeated = new Set<number>();
  job.table.keys.forEach((value, row) => {
    const key = even(value);
    if (isBlank(key)) return;
    const first = at.get(key);
    if (first === undefined) at.set(key, row);
    else repeated.add(first);
  });
  const rows = table.cells[place].map((value) => at.get(even(value)));
  let unread = 0;
  let doubtful = 0;
  for (const row of rows) {
    if (row === undefined) unread += 1;
    else if (repeated.has(row)) doubtful += 1;
  }
  const fresh = job.table.columns.map(({ name, values }, index) => ({ id: `${job.id}.${index}`, name, cells: rows.map((row) => (row === undefined ? job.otherwise : (values[row] ?? ""))) }));
  return { ...insert(table, [], place + 1, fresh), unread, doubtful };
}

/** Puts new columns at a place and takes out others. */
function insert(table: Table, gone: readonly number[], at: number, fresh: readonly { id: string; name: string; cells: Cells }[]): Outcome {
  const before = table.columns.map((column, index) => ({ column, cells: table.cells[index], gone: gone.includes(index) }));
  const parts = [...before.slice(0, at), ...fresh.map(({ id, name, cells }) => ({ column: { id, name }, cells, gone: false })), ...before.slice(at)].filter((part) => !part.gone);
  const names = uniqueNames(parts.map(({ column }) => column.name));
  return outcome({ columns: parts.map(({ column }, index) => (column.name === names[index] ? column : { id: column.id, name: names[index] })), cells: parts.map(({ cells }) => cells), rows: table.rows }, "columns", fresh.length);
}

function edit(table: Table, { cells }: JobOf<"edit">): Outcome {
  const at = cells.length > 8 ? new Map(table.rows.map((id, row) => [id, row])) : null;
  const next = new Map<number, string[]>();
  const touched = new Set<string>();
  for (const { row: id, column, value } of cells) {
    const place = placeOf(table, column);
    const row = at ? (at.get(id) ?? -1) : table.rows.indexOf(id);
    if (place < 0 || row < 0) continue;
    const copy = next.get(place) ?? table.cells[place].slice();
    if (copy[row] === value) continue;
    copy[row] = value;
    next.set(place, copy);
    touched.add(`${row}:${place}`);
  }
  return outcome(next.size ? withCells(table, next) : table, "cells", touched.size);
}

function fill(table: Table, { columns, from, text }: JobOf<"fill">): Outcome {
  if (from === "text") return mapCells(table, columns, (value) => (isBlank(value) ? text : value));
  const { places, missing } = placesOf(table, columns);
  const next = new Map<number, Cells>();
  let changed = 0;
  const rows = table.rows.map((_, row) => row).filter((row) => !isBlankRow(table, row));
  if (from === "below") rows.reverse();
  for (const place of places) {
    const copy = table.cells[place].slice();
    let last = "";
    let count = 0;
    for (const row of rows) {
      if (!isBlank(copy[row])) last = copy[row];
      else if (last) {
        copy[row] = last;
        count += 1;
      }
    }
    if (count) next.set(place, copy);
    changed += count;
  }
  return outcome(next.size ? withCells(table, next) : table, "cells", changed, { missing, problem: places.length ? undefined : "noColumn" });
}

/** Runs one step. The table that goes in is never changed. */
export function run(table: Table, step: Step): Outcome {
  switch (step.kind) {
    case "letters":
      return mapCells(table, step.columns, mendLetters, true);
    case "spaces":
      return mapCells(table, step.columns, (value) => trimSpaces(value, step));
    case "fillers": {
      const words = new Set(step.words.map((word) => word.trim().toLowerCase()).filter(Boolean));
      return mapCells(table, step.columns, (value) => (value.length < 40 && words.has(value.trim().toLowerCase()) ? "" : value));
    }
    case "blankRows":
      return drop(table, findBlankRows(table));
    case "blankColumns": {
      if (!table.rows.length) return outcome(table, "columns", 0);
      const order = table.cells.flatMap((column, index) => (column.every(isBlank) ? [] : [index]));
      if (!order.length) return outcome(table, "columns", 0, { problem: "lastColumn" });
      const blank = table.columns.length - order.length;
      return blank ? outcome(arrange(table, order), "columns", blank) : outcome(table, "columns", 0);
    }
    case "doubles": {
      const { places, missing } = placesOf(table, step.columns);
      return places.length ? drop(table, findDoubles(table, step), { missing }) : outcome(table, "rows", 0, { missing, problem: "noColumn" });
    }
    case "case":
      return mapCells(table, step.columns, (value) => changeCase(value, step.mode, step.onlyFlat));
    case "phones":
      return translate(table, step.columns, () => (value) => cleanPhone(value, step));
    case "dates": {
      const learnt = new Set<Learnt>();
      const done = translate(table, step.columns, (values) => {
        const agreed = orderIn(values);
        if (agreed) learnt.add(agreed);
        const order = step.order === "auto" ? (agreed ?? step.usual) : step.order;
        return (value) => {
          const read = readDate(value, true);
          if (!read) return null;
          return read.sure || order ? writeDate(settle(read, order ?? "day"), step.format, step.language, step.keepTime) : open;
        };
      });
      return { ...done, learnt: alike(learnt) };
    }
    case "numbers": {
      const learnt = new Set<Learnt>();
      const done = translate(table, step.columns, (values) => {
        const evidence: NumberEvidence = { dot: 0, comma: 0 };
        for (const [value, count] of values) weighNumber(value, count, evidence);
        const agreed = agreedDecimal(evidence);
        if (agreed) learnt.add(agreed);
        return (value) => {
          const read = readNumber(value);
          return read ? (writeNumber(read, step, agreed ?? step.usual ?? null) ?? open) : null;
        };
      });
      return { ...done, learnt: alike(learnt) };
    }
    case "merge":
      return mapCells(table, [step.column], merger(step.groups, step.loose));
    case "replace":
      return replace(table, step);
    case "fill":
      return fill(table, step);
    case "filter": {
      const place = placeOf(table, step.column);
      if (place < 0) return outcome(table, "rows", 0, { missing: [step.column], problem: "noColumn" });
      const cells = table.cells[place];
      const test = tester(step, cells);
      if (!test) return outcome(table, "rows", 0, { problem: "nothingToFind" });
      const { passes, left } = test;
      // A row whose date can be read in two ways stays, whatever the filter does with the others.
      const picked = pickRows(table, (row) => !left?.doubtful.has(cells[row]) && passes(cells[row]) !== step.keep);
      const sum = (counts: ReadonlyMap<string, number> | undefined) => [...(counts?.values() ?? [])].reduce((all, count) => all + count, 0);
      return drop(table, picked, left && { doubtful: sum(left.doubtful), unread: sum(left.unread), left: new Map([[step.column, left]]) });
    }
    case "sort":
      return sort(table, step);
    case "rename": {
      const place = placeOf(table, step.column);
      const name = step.name.trim();
      if (place < 0) return outcome(table, "columns", 0, { missing: [step.column], problem: "noColumn" });
      if (!name || name === table.columns[place].name) return outcome(table, "columns", 0);
      const others = new Set(table.columns.flatMap((column, index) => (index === place ? [] : [column.name.toLowerCase()])));
      let next = name;
      for (let count = 2; others.has(next.toLowerCase()); count += 1) next = `${name} (${count})`;
      return outcome({ ...table, columns: table.columns.map((column, index) => (index === place ? { id: column.id, name: next } : column)) }, "columns", 1);
    }
    case "move": {
      const from = placeOf(table, step.column);
      const to = Math.max(0, Math.min(table.columns.length - 1, step.to));
      if (from < 0) return outcome(table, "columns", 0, { missing: [step.column], problem: "noColumn" });
      if (from === to) return outcome(table, "columns", 0);
      const order = table.columns.map((_, index) => index);
      order.splice(to, 0, ...order.splice(from, 1));
      return outcome(arrange(table, order), "columns", 1);
    }
    case "drop": {
      const { places, missing } = placesOf(table, step.columns);
      if (places.length === table.columns.length) return outcome(table, "columns", 0, { problem: "lastColumn" });
      if (!places.length) return outcome(table, "columns", 0, { missing, problem: "noColumn" });
      return outcome(arrange(table, table.columns.flatMap((_, index) => (places.includes(index) ? [] : [index]))), "columns", places.length, { missing });
    }
    case "layout":
      return layout(table, step);
    case "split":
      return split(table, step);
    case "join":
      return join(table, step);
    case "lookup":
      return lookup(table, step);
    case "edit":
      return edit(table, step);
    case "rows": {
      const ids = new Set(step.drop);
      return drop(table, pickRows(table, (row) => ids.has(table.rows[row])));
    }
  }
}

/** Runs all steps that are switched on, one after the other. */
export function wash(table: Table, steps: readonly Step[]): { table: Table; outcomes: (Outcome | null)[] } {
  let now = table;
  const outcomes = steps.map((step) => {
    if (step.off) return null;
    const done = run(now, step);
    now = done.table;
    return done;
  });
  return { table: now, outcomes };
}

/** Changes made by hand belong to one file. They cannot be part of a programme for the next one. */
export const isByHand = (job: Job): boolean => job.kind === "edit" || job.kind === "rows";
