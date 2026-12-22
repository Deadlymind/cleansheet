import { locale, plural, t } from "@/i18n";
import { formatCount, notice, projectRow, type Message } from "./display";
import { cleanPhoneValue, type PhoneOptions } from "./phone";
import { type Column, type Dataset, type Row, type TransformResult } from "./types";

/* ------------------------------------------------------------------------ */
/* Helpers                                                                    */
/* ------------------------------------------------------------------------ */

function columnIndices(ds: Dataset, columnIds: string[] | "all"): number[] {
  if (columnIds === "all") return ds.columns.map((_, i) => i);
  const wanted = new Set(columnIds);
  const out: number[] = [];
  ds.columns.forEach((col, i) => {
    if (wanted.has(col.id)) out.push(i);
  });
  return out;
}

const isBlank = (v: string) => v.trim() === "";

/** Applies `fn` to the selected cells, copying only the rows that change. */
function mapCells(
  ds: Dataset,
  columnIds: string[] | "all",
  fn: (value: string) => string,
  preserveSampleFormatting = false,
): { dataset: Dataset; changed: number } {
  const idx = columnIndices(ds, columnIds);
  let changed = 0;
  const rows = ds.rows.map((row) => {
    let copy: Row | null = null;
    for (const c of idx) {
      const before = row[c];
      const after = fn(before);
      if (after !== before) {
        if (!copy) {
          copy = row.slice();
          if (row.sampleLabels) copy.sampleLabels = { ...row.sampleLabels };
        }
        const id = ds.columns[c].id;
        const render = copy.sampleLabels?.[id];
        if (copy.sampleLabels && render) {
          // Formatting can be replayed on another locale. A replacement is user data.
          if (preserveSampleFormatting) copy.sampleLabels[id] = () => fn(render());
          else delete copy.sampleLabels[id];
        }
        copy[c] = after;
        changed++;
      }
    }
    return copy ?? row;
  });
  return { dataset: changed ? { columns: ds.columns, rows } : ds, changed };
}

function noChange(ds: Dataset, summary: Message): TransformResult {
  return { dataset: ds, changed: 0, ...notice(summary) };
}

/* ------------------------------------------------------------------------ */
/* Rows                                                                       */
/* ------------------------------------------------------------------------ */

export interface DuplicateOptions {
  /** Columns that make a row unique. "all" compares entire rows. */
  columnIds: string[] | "all";
  ignoreCase: boolean;
  ignoreWhitespace: boolean;
}

function normaliseKey(v: string, o: { ignoreCase: boolean; ignoreWhitespace: boolean }): string {
  let s = v;
  if (o.ignoreWhitespace) s = s.trim().replace(/\s+/g, " ");
  if (o.ignoreCase) s = s.toLowerCase();
  return s;
}

export function countDuplicates(ds: Dataset, o: DuplicateOptions): number {
  const idx = columnIndices(ds, o.columnIds);
  if (idx.length === 0) return 0;
  const seen = new Set<string>();
  let dupes = 0;
  for (const row of ds.rows) {
    const key = idx.map((c) => normaliseKey(row[c], o)).join("\u001f");
    if (seen.has(key)) dupes++;
    else seen.add(key);
  }
  return dupes;
}

export function removeDuplicates(ds: Dataset, o: DuplicateOptions): TransformResult {
  const idx = columnIndices(ds, o.columnIds);
  if (idx.length === 0) return noChange(ds, "Select at least one column to compare.");
  const seen = new Set<string>();
  const rows: string[][] = [];
  for (const row of ds.rows) {
    const key = idx.map((c) => normaliseKey(row[c], o)).join("\u001f");
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  const removed = ds.rows.length - rows.length;
  if (!removed) return noChange(ds, "No duplicate rows found.");
  return { dataset: { columns: ds.columns, rows }, changed: removed, ...notice(() => plural(removed, "Removed {count} duplicate row.", "Removed {count} duplicate rows.")) };
}

export function removeEmptyRows(ds: Dataset): TransformResult {
  const rows = ds.rows.filter((row) => !row.every(isBlank));
  const removed = ds.rows.length - rows.length;
  if (!removed) return noChange(ds, "No empty rows found.");
  return { dataset: { columns: ds.columns, rows }, changed: removed, ...notice(() => plural(removed, "Removed {count} empty row.", "Removed {count} empty rows.")) };
}

export function removeEmptyColumns(ds: Dataset): TransformResult {
  const keep = ds.columns.map((_, c) => ds.rows.some((row) => !isBlank(row[c])));
  const removed = keep.filter((k) => !k).length;
  if (!removed) return noChange(ds, "No empty columns found.");
  if (removed === ds.columns.length) return noChange(ds, "Every column is empty, so nothing was removed.");
  const columns = ds.columns.filter((_, c) => keep[c]);
  const rows = ds.rows.map((row) => projectRow(row, row.filter((_, c) => keep[c])));
  return { dataset: { columns, rows }, changed: removed, ...notice(() => plural(removed, "Removed {count} empty column.", "Removed {count} empty columns.")) };
}

export type FilterOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "notContains"
  | "startsWith"
  | "endsWith"
  | "isEmpty"
  | "isNotEmpty"
  | "greaterThan"
  | "lessThan"
  | "inList";

export const FILTER_OPERATORS: { value: FilterOperator; label: string; needsValue: boolean }[] = [
  { value: "inList", label: "is one of the selected values", needsValue: false },
  { value: "equals", label: "equals", needsValue: true },
  { value: "notEquals", label: "does not equal", needsValue: true },
  { value: "contains", label: "contains", needsValue: true },
  { value: "notContains", label: "does not contain", needsValue: true },
  { value: "startsWith", label: "starts with", needsValue: true },
  { value: "endsWith", label: "ends with", needsValue: true },
  { value: "isEmpty", label: "is empty", needsValue: false },
  { value: "isNotEmpty", label: "is not empty", needsValue: false },
  { value: "greaterThan", label: "is greater than (number)", needsValue: true },
  { value: "lessThan", label: "is less than (number)", needsValue: true },
];

export interface FilterOptions {
  columnId: string;
  operator: FilterOperator;
  value: string;
  values: string[];
  matchCase: boolean;
  /** keep = keep matching rows, remove = delete matching rows. */
  mode: "keep" | "remove";
}

export function toNumber(v: string): number | null {
  let s = v.trim().replace(/[\s$€£¥%]/g, "");
  // A comma followed by one, two or four and more digits is a decimal comma (9,99 or 1.234,56); 1,200 stays a thousand.
  if (/^[-+]?(\d+,(\d{1,2}|\d{4,})|0,\d+|\d{1,3}(\.\d{3})+,\d+)$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (s === "" || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function buildRowPredicate(ds: Dataset, o: FilterOptions): ((row: string[]) => boolean) | null {
  const c = ds.columns.findIndex((col) => col.id === o.columnId);
  if (c === -1) return null;
  const norm = (v: string) => (o.matchCase ? v : v.toLowerCase());
  const target = norm(o.value);
  const targetNum = toNumber(o.value);
  const list = new Set(o.values.map(norm));
  return (row) => {
    const raw = row[c] ?? "";
    const v = norm(raw);
    switch (o.operator) {
      case "equals":
        return v.trim() === target.trim();
      case "notEquals":
        return v.trim() !== target.trim();
      case "contains":
        return v.includes(target);
      case "notContains":
        return !v.includes(target);
      case "startsWith":
        return v.trimStart().startsWith(target);
      case "endsWith":
        return v.trimEnd().endsWith(target);
      case "isEmpty":
        return isBlank(raw);
      case "isNotEmpty":
        return !isBlank(raw);
      case "greaterThan": {
        const n = toNumber(raw);
        return n !== null && targetNum !== null && n > targetNum;
      }
      case "lessThan": {
        const n = toNumber(raw);
        return n !== null && targetNum !== null && n < targetNum;
      }
      case "inList":
        return list.has(v);
    }
  };
}

export function filterRows(ds: Dataset, o: FilterOptions): TransformResult {
  const predicate = buildRowPredicate(ds, o);
  if (!predicate) return noChange(ds, "Choose a column to filter by.");
  const rows = ds.rows.filter((row) => (o.mode === "keep" ? predicate(row) : !predicate(row)));
  const removed = ds.rows.length - rows.length;
  if (!removed) return noChange(ds, "The filter did not remove any rows.");
  const remaining = rows.length;
  return {
    dataset: { columns: ds.columns, rows },
    changed: removed,
    ...notice(() => t("Filtered out {removed}. Remaining rows: {remaining}.", {
      removed: plural(removed, "{count} row", "{count} rows"), remaining: formatCount(remaining),
    })),
  };
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function sortRows(ds: Dataset, columnId: string, direction: "asc" | "desc"): TransformResult {
  const c = ds.columns.findIndex((col) => col.id === columnId);
  if (c === -1) return noChange(ds, "Column not found.");
  const dir = direction === "asc" ? 1 : -1;
  const rows = ds.rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => {
      const av = a.row[c];
      const bv = b.row[c];
      const ae = isBlank(av);
      const be = isBlank(bv);
      if (ae || be) return ae === be ? a.i - b.i : ae ? 1 : -1; // empties last
      const an = toNumber(av);
      const bn = toNumber(bv);
      const cmp = an !== null && bn !== null ? an - bn : collator.compare(av, bv);
      return cmp === 0 ? a.i - b.i : cmp * dir;
    })
    .map((x) => x.row);
  const moved = rows.reduce((n, row, i) => n + (row !== ds.rows[i] ? 1 : 0), 0);
  const column = ds.columns[c];
  const name = () => column.generated?.() ?? column.name;
  if (!moved) return noChange(ds, () => t('Rows are already sorted by "{name}".', { name: name() }));
  return {
    dataset: { columns: ds.columns, rows },
    changed: moved,
    ...notice(() => t('Sorted by "{name}" ({order}).', { name: name(), order: direction === "asc" ? "A → Z" : "Z → A" })),
  };
}

export function editCell(ds: Dataset, rowIndex: number, columnId: string, value: string): TransformResult {
  const c = ds.columns.findIndex((col) => col.id === columnId);
  if (c === -1 || rowIndex < 0 || rowIndex >= ds.rows.length) return noChange(ds, "Cell not found.");
  if (ds.rows[rowIndex][c] === value) return noChange(ds, "Value unchanged.");
  const rows = ds.rows.slice();
  rows[rowIndex] = rows[rowIndex].slice();
  if (ds.rows[rowIndex].sampleLabels) {
    rows[rowIndex].sampleLabels = { ...ds.rows[rowIndex].sampleLabels };
    delete rows[rowIndex].sampleLabels![columnId];
  }
  rows[rowIndex][c] = value;
  return { dataset: { columns: ds.columns, rows }, changed: 1, ...notice("Cell updated.") };
}

export function deleteRows(ds: Dataset, rowIndices: number[]): TransformResult {
  const drop = new Set(rowIndices);
  const rows = ds.rows.filter((_, i) => !drop.has(i));
  const removed = ds.rows.length - rows.length;
  if (!removed) return noChange(ds, "No rows deleted.");
  return { dataset: { columns: ds.columns, rows }, changed: removed, ...notice(() => plural(removed, "Deleted {count} row.", "Deleted {count} rows.")) };
}

/* ------------------------------------------------------------------------ */
/* Columns                                                                    */
/* ------------------------------------------------------------------------ */

export function renameColumn(ds: Dataset, columnId: string, name: string): TransformResult {
  const trimmed = name.trim();
  const col = ds.columns.find((c) => c.id === columnId);
  if (!col) return noChange(ds, "Column not found.");
  if (!trimmed) return noChange(ds, "Column names cannot be empty.");
  if (col.name === trimmed) return noChange(ds, "Name unchanged.");
  const columns = ds.columns.map((c) => (c.id === columnId ? { id: c.id, name: trimmed } : c));
  return { dataset: { columns, rows: ds.rows }, changed: 1, ...notice(() => t('Renamed "{name}" to "{newName}".', { name: col.generated?.() ?? col.name, newName: trimmed })) };
}

export function moveColumn(ds: Dataset, columnId: string, toIndex: number): TransformResult {
  const from = ds.columns.findIndex((c) => c.id === columnId);
  const to = Math.max(0, Math.min(ds.columns.length - 1, toIndex));
  if (from === -1 || from === to) return noChange(ds, "Column not moved.");
  const order = ds.columns.map((_, i) => i);
  order.splice(from, 1);
  order.splice(to, 0, from);
  const columns = order.map((i) => ds.columns[i]);
  const rows = ds.rows.map((row) => projectRow(row, order.map((i) => row[i])));
  const moved = ds.columns[from];
  return { dataset: { columns, rows }, changed: 1, ...notice(() => t('Moved "{name}".', { name: moved.generated?.() ?? moved.name })) };
}

export function deleteColumns(ds: Dataset, columnIds: string[]): TransformResult {
  const drop = new Set(columnIds);
  const keep = ds.columns.map((c) => !drop.has(c.id));
  const removed = keep.filter((k) => !k).length;
  if (!removed) return noChange(ds, "No columns deleted.");
  if (removed === ds.columns.length) return noChange(ds, "At least one column must remain.");
  const first = ds.columns.find((c) => drop.has(c.id))!;
  return {
    dataset: { columns: ds.columns.filter((_, i) => keep[i]), rows: ds.rows.map((row) => projectRow(row, row.filter((_, i) => keep[i]))) },
    changed: removed,
    ...notice(() => removed === 1 ? t('Deleted column "{name}".', { name: first.generated?.() ?? first.name }) : plural(removed, "Deleted {count} column.", "Deleted {count} columns.")),
  };
}

/**
 * Applies a full column layout in one step: the array order is the new column
 * order, names are the new names, and any column not listed is deleted.
 */
export function applyColumnLayout(ds: Dataset, layout: Column[]): TransformResult {
  const index = new Map(ds.columns.map((c, i) => [c.id, i]));
  const valid = layout.filter((c) => index.has(c.id));
  if (valid.length === 0) return noChange(ds, "At least one column must remain.");
  const names = valid.map((c) => c.name.trim());
  if (names.some((n) => n === "")) return noChange(ds, "Column names cannot be empty.");

  const order = valid.map((c) => index.get(c.id)!);
  const deleted = ds.columns.length - valid.length;
  const renamed = valid.filter((c, i) => ds.columns[order[i]].name !== names[i]).length;
  // Deleting columns shifts indices, so "reordered" means the kept columns
  // are no longer in ascending original order.
  const reordered = order.some((o, i) => i > 0 && o < order[i - 1]);
  if (!deleted && !renamed && !reordered) return noChange(ds, "No column changes to apply.");

  const columns = valid.map((c, i) => ds.columns[order[i]].name === names[i] ? ds.columns[order[i]] : { id: c.id, name: names[i] });
  const rows = ds.rows.map((row) => projectRow(row, order.map((i) => row[i])));
  const describe = () => {
    const parts: string[] = [];
    if (renamed) parts.push(plural(renamed, "renamed {count} column", "renamed {count} columns"));
    if (deleted) parts.push(plural(deleted, "deleted {count} column", "deleted {count} columns"));
    if (reordered) parts.push(t("reordered columns"));
    const summary = parts.join(locale() === "en" ? ", " : " · ");
    return locale() === "en" ? summary[0].toUpperCase() + summary.slice(1) + "." : summary;
  };
  return { dataset: { columns, rows }, changed: deleted + renamed + (reordered ? 1 : 0), ...notice(describe) };
}

/* ------------------------------------------------------------------------ */
/* Cell values                                                                */
/* ------------------------------------------------------------------------ */

export interface TrimOptions {
  columnIds: string[] | "all";
  collapseSpaces: boolean;
  removeLineBreaks: boolean;
  removeInvisible: boolean;
}

// Zero-width space, word joiner, BOM and soft hyphen. Not the zero-width joiner and non-joiner:
// they hold emoji such as the family emoji together and separate letters in Persian and Indic words.
const INVISIBLE_RE = /[\u200B\u2060\uFEFF\u00AD]/g;

export function trimWhitespace(ds: Dataset, o: TrimOptions): TransformResult {
  const { dataset, changed } = mapCells(ds, o.columnIds, (v) => {
    let s = v;
    if (o.removeInvisible) s = s.replace(INVISIBLE_RE, "").replace(/ /g, " ");
    if (o.removeLineBreaks) s = s.replace(/\s*[\r\n]+\s*/g, " ");
    if (o.collapseSpaces) s = s.replace(/[ \t]{2,}/g, " ");
    return s.trim();
  }, true);
  if (!changed) return noChange(ds, "No extra whitespace found.");
  return { dataset, changed, ...notice(() => plural(changed, "Cleaned whitespace in {count} cell.", "Cleaned whitespace in {count} cells.")) };
}

export type CaseMode = "upper" | "lower" | "title" | "sentence";

export const CASE_LABELS: Record<CaseMode, string> = {
  upper: "UPPERCASE",
  lower: "lowercase",
  title: "Title Case",
  sentence: "Sentence case",
};

export function toTitleCase(s: string): string {
  // A word that starts with a digit keeps its letters as they are: 21st, not 21St.
  return s.toLowerCase().replace(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*/gu, (w) => (/^\p{L}/u.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w));
}

export function toSentenceCase(s: string): string {
  return s.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toUpperCase());
}

export function changeCase(ds: Dataset, columnIds: string[] | "all", mode: CaseMode): TransformResult {
  const fn =
    mode === "upper"
      ? (v: string) => v.toUpperCase()
      : mode === "lower"
        ? (v: string) => v.toLowerCase()
        : mode === "title"
          ? toTitleCase
          : toSentenceCase;
  const { dataset, changed } = mapCells(ds, columnIds, fn, true);
  if (!changed) return noChange(ds, `All selected values are already ${CASE_LABELS[mode]}.`);
  return { dataset, changed, ...notice(() => plural(changed, "Converted {count} cell to {mode}.", "Converted {count} cells to {mode}.", { mode: t(CASE_LABELS[mode]) })) };
}

export interface FindReplaceOptions {
  find: string;
  replace: string;
  columnIds: string[] | "all";
  matchCase: boolean;
  wholeCell: boolean;
  useRegex: boolean;
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Returns a matcher, or an error message when the options are invalid. */
export function buildFindRegex(o: Pick<FindReplaceOptions, "find" | "matchCase" | "wholeCell" | "useRegex">): RegExp | string {
  if (o.find === "" && !o.wholeCell) return t("Enter text to find, or enable “Match entire cell” to fill empty cells.");
  const source = o.useRegex ? o.find : escapeRegExp(o.find);
  try {
    const body = o.wholeCell ? `^(?:${source})$` : source;
    const flags = o.matchCase ? "g" : "gi";
    try {
      return new RegExp(body, flags + "u");
    } catch (err) {
      // The u flag rejects escapes such as \- and \@ that are fine in an ordinary pattern.
      if (!o.useRegex) throw err;
      return new RegExp(body, flags);
    }
  } catch (err) {
    return locale() === "en"
      ? `Invalid regular expression: ${err instanceof Error ? err.message : String(err)}`
      : t("Invalid regular expression. Check the pattern and try again.");
  }
}

export function countMatches(ds: Dataset, o: FindReplaceOptions): number {
  const re = buildFindRegex(o);
  if (typeof re === "string") return 0;
  const idx = columnIndices(ds, o.columnIds);
  let n = 0;
  for (const row of ds.rows) {
    for (const c of idx) {
      re.lastIndex = 0;
      if (o.find === "" ? row[c] === "" : re.test(row[c])) n++;
    }
  }
  return n;
}

export function findReplace(ds: Dataset, o: FindReplaceOptions): TransformResult {
  const re = buildFindRegex(o);
  if (typeof re === "string") return noChange(ds, () => String(buildFindRegex(o)));
  const replacement = o.useRegex ? o.replace : o.replace.replace(/\$/g, "$$$$");
  const { dataset, changed } = mapCells(ds, o.columnIds, (v) => {
    if (o.find === "") return v === "" ? o.replace : v;
    re.lastIndex = 0;
    return v.replace(re, replacement);
  });
  if (!changed) return noChange(ds, "No matches found.");
  return { dataset, changed, ...notice(() => plural(changed, "Replaced values in {count} cell.", "Replaced values in {count} cells.")) };
}

export function cleanPhones(ds: Dataset, columnIds: string[], o: PhoneOptions): TransformResult {
  if (columnIds.length === 0) return noChange(ds, "Select at least one phone column.");
  const { dataset, changed } = mapCells(ds, columnIds, (v) => cleanPhoneValue(v, o));
  if (!changed) return noChange(ds, "Phone numbers are already clean.");
  return { dataset, changed, ...notice(() => plural(changed, "Cleaned {count} phone number.", "Cleaned {count} phone numbers.")) };
}

/** Distinct values of a column with counts, most frequent first. */
export function distinctValues(ds: Dataset, columnId: string, limit = 1000): { value: string; count: number }[] {
  const c = ds.columns.findIndex((col) => col.id === columnId);
  if (c === -1) return [];
  const counts = new Map<string, number>();
  for (const row of ds.rows) counts.set(row[c], (counts.get(row[c]) ?? 0) + 1);
  return Array.from(counts, ([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || collator.compare(a.value, b.value))
    .slice(0, limit);
}

/** Guesses which columns hold phone numbers, from the header and the values. */
export function guessPhoneColumns(ds: Dataset): string[] {
  const byName = ds.columns.filter((c) => /phone|mobile|cell|tel|fax|whatsapp/i.test(c.name) || c.name === t("Phone") || c.name === t("Rep Phone")).map((c) => c.id);
  if (byName.length) return byName;
  const sample = ds.rows.slice(0, 200);
  return ds.columns
    .filter((_, c) => {
      const filled = sample.filter((r) => !isBlank(r[c]));
      if (filled.length < 3) return false;
      const phoneish = filled.filter((r) => /^[+(]?[\d\s().\-]{7,}(\s*(ext\.?|x)\s*\d+)?$/i.test(r[c].trim()));
      return phoneish.length / filled.length > 0.8;
    })
    .map((c) => c.id);
}
