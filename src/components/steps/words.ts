/** Puts steps into words: what each kind is called, what it is about, and what it did. */
import type { SymbolName } from "@/components/symbols";
import { type DateFormat, readDate, settle, writeDate } from "@/engine/dates";
import type { FilterTest, Job, JobOf, StepKind, Unit } from "@/engine/steps";
import type { CaseMode } from "@/engine/spaces";
import type { Columns } from "@/engine/table";
import { locale, plural, t } from "@/i18n";
import { amount, counted } from "@/lib/figures";

type Look = { name: string; symbol: SymbolName };
/** The names are English texts; `t()` or the page translates them. */
export const stepLooks: Record<StepKind, Look> = {
  letters: { name: "Repair garbled letters", symbol: "letters" },
  spaces: { name: "Trim whitespace", symbol: "spaces" },
  fillers: { name: "Clear words for nothing", symbol: "fillers" },
  blankRows: { name: "Remove empty rows", symbol: "blankRows" },
  blankColumns: { name: "Remove empty columns", symbol: "blankColumns" },
  doubles: { name: "Remove duplicates", symbol: "doubles" },
  case: { name: "Change case", symbol: "case" },
  phones: { name: "Clean phone numbers", symbol: "phones" },
  dates: { name: "Write dates one way", symbol: "dates" },
  numbers: { name: "Write numbers one way", symbol: "numbers" },
  merge: { name: "Merge similar values", symbol: "similar" },
  replace: { name: "Find & replace", symbol: "replace" },
  fill: { name: "Fill empty cells", symbol: "fill" },
  filter: { name: "Filter rows", symbol: "filter" },
  sort: { name: "Sort rows", symbol: "sort" },
  rename: { name: "Rename a column", symbol: "columns" },
  move: { name: "Move a column", symbol: "columns" },
  drop: { name: "Delete columns", symbol: "columns" },
  layout: { name: "Manage columns", symbol: "columns" },
  split: { name: "Split a column", symbol: "split" },
  join: { name: "Join columns", symbol: "join" },
  lookup: { name: "Look up columns", symbol: "lookup" },
  edit: { name: "Edit by hand", symbol: "hand" },
  rows: { name: "Delete rows", symbol: "rows" },
};

export const caseNames: Record<CaseMode, string> = { upper: "UPPERCASE", lower: "lowercase", title: "Title Case", sentence: "Sentence case" };
export const testNames: Record<FilterTest, string> = {
  inList: "is one of the selected values",
  contains: "contains",
  notContains: "does not contain",
  equals: "equals",
  notEquals: "does not equal",
  startsWith: "starts with",
  endsWith: "ends with",
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
  greaterThan: "is greater than (number)",
  lessThan: "is less than (number)",
  notBefore: "is on or after (date)",
  before: "is before (date)",
};

const listed = (names: readonly string[]): string => new Intl.ListFormat(locale(), { type: "unit", style: "short" }).format(names);
const quoted = (text: string): string => `“${text}”`;
/** A separator as a word. A comma alone is easy to overlook. */
export function signName(sign: string): string {
  const names: Record<string, string> = { " ": t("Space"), ",": t("Comma"), ";": t("Semicolon"), "\t": t("Tab"), "\n": t("Line break"), "|": t("Pipe") };
  return names[sign] ?? sign;
}

/** One day in every format, so that people see what they choose. */
export const dateExample = (format: DateFormat): string => writeDate({ year: 2026, month: 12, day: 31, time: "" }, format, locale(), false);

export type NameOf = (id: string) => string;
export function columnsText(columns: Columns, nameOf: NameOf): string {
  if (columns === "all") return t("All columns");
  return columns.length <= 3 ? listed(columns.map(nameOf)) : plural(columns.length, "{count} column", "{count} columns");
}

/** A condition of a filter as part of a sentence. */
function conditionText({ test, value, values }: JobOf<"filter">, column: string): string {
  if (test === "inList") return t("{column} is one of {values}", { column, values: `${listed(values.slice(0, 3).map((entry) => (entry ? quoted(entry) : t("(empty)"))))}${values.length > 3 ? "…" : ""}` });
  const day = test === "notBefore" || test === "before" ? readDate(value) : null;
  if (day) return t(test === "before" ? "{column} is before {day}" : "{column} is on or after {day}", { column, day: writeDate(settle(day, "day"), "long", locale(), false) });
  // The words in brackets help to choose a condition. Here the value speaks for itself.
  const words = `${column} ${t(testNames[test]).replace(/\s*[(（][^)）]*[)）]$/, "")}`;
  return test === "isEmpty" || test === "isNotEmpty" ? words : `${words} ${quoted(value)}`;
}

/** What a step is about, in one short line. */
export function describe(job: Job, nameOf: NameOf): string {
  switch (job.kind) {
    case "letters":
    case "spaces":
    case "fill":
      return columnsText(job.columns, nameOf);
    case "fillers":
      return listed(job.words.slice(0, 4).map(quoted));
    case "blankRows":
      return t("Rows where every cell is blank");
    case "blankColumns":
      return t("Columns with no values");
    case "doubles":
      return job.columns === "all" ? t("Whole rows") : columnsText(job.columns, nameOf);
    case "case":
      return `${columnsText(job.columns, nameOf)}: ${t(caseNames[job.mode])}`;
    case "phones":
      return `${columnsText(job.columns, nameOf)}: ${job.style === "world" ? "+12125550119" : "2125550119"}`;
    case "dates":
      return `${columnsText(job.columns, nameOf)}: ${dateExample(job.format)}`;
    case "numbers":
      return `${columnsText(job.columns, nameOf)}: 1${job.thousands}234${job.decimal}50`;
    case "merge": {
      const spellings = job.groups.reduce((sum, { from }) => sum + from.length, 0);
      return `${nameOf(job.column)}: ${plural(spellings, "{count} spelling", "{count} spellings")}`;
    }
    case "replace":
      return t("{old} becomes {new}", { old: job.find ? quoted(job.find) : t("(empty)"), new: job.replace ? quoted(job.replace) : t("(empty)") });
    case "filter":
      return t(job.keep ? "Keep if {condition}" : "Remove if {condition}", { condition: conditionText(job, nameOf(job.column)) });
    case "sort":
      return listed(job.by.map(({ column, down }) => `${nameOf(column)} ${down ? "Z–A" : "A–Z"}`));
    case "rename":
      return t("{old} becomes {new}", { old: quoted(nameOf(job.column)), new: quoted(job.name) });
    case "move":
      return nameOf(job.column);
    case "drop":
      return columnsText(job.columns, nameOf);
    case "layout":
      return plural(job.columns.length, "{count} column", "{count} columns");
    case "split":
      return `${nameOf(job.column)}: ${listed(job.names)}`;
    case "join":
      return `${listed(job.columns.map(nameOf))}: ${job.name}`;
    case "lookup":
      return `${listed(job.table.columns.map(({ name }) => name))} (${job.table.name})`;
    case "edit": {
      const [first, more] = job.cells;
      if (first && !more) return `${nameOf(first.column)}: ${first.value.trim() ? first.value : t("(empty)")}`;
      return columnsText([...new Set(job.cells.map(({ column }) => column))], nameOf);
    }
    case "rows":
      return job.drop.length === 1 ? t("Row {number}", { number: job.drop[0] + 1 }) : t("Rows {numbers}", { numbers: `${listed(job.drop.slice(0, 4).map((id) => amount(id + 1)))}${job.drop.length > 4 ? "…" : ""}` });
  }
}

export function countText(count: number, unit: Unit): string {
  if (unit === "rows") return counted(count, "{count} row", "{count} rows");
  return unit === "columns" ? counted(count, "{count} column", "{count} columns") : counted(count, "{count} cell", "{count} cells");
}
