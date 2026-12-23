/** What a tool starts with when it is opened: the columns and options that suit the table. */
import { readDate } from "@/engine/dates";
import { fillerWords } from "@/engine/fillers";
import { numberDefaults, readNumber } from "@/engine/numbers";
import { phoneDefaults } from "@/engine/phones";
import type { ColumnKind } from "@/engine/profile";
import type { FilterTest, Job, JobOf, StepKind } from "@/engine/steps";
import type { Column } from "@/engine/table";
import type { Report } from "@/machine/types";

/** The steps that have a panel with options. The others are done with one click, or by hand in the table. */
export const toolKinds = ["doubles", "filter", "sort", "layout", "split", "join", "lookup", "spaces", "letters", "fillers", "merge", "replace", "fill", "case", "phones", "dates", "numbers", "check"] as const;
export type ToolKind = (typeof toolKinds)[number];
export const isTool = (kind: StepKind): kind is ToolKind => (toolKinds as readonly string[]).includes(kind);

export type Scene = { columns: readonly Column[]; report: Report | null; language: string };

/** The kind of each column, by id. */
export const kindsIn = (report: Report | null): ReadonlyMap<string, ColumnKind> => new Map(report?.columns.map(({ id }, place) => [id, report.profiles[place].kind]));

export function jobFor(kind: ToolKind, { columns, report, language }: Scene, column: string | null = null): Job {
  const kinds = kindsIn(report);
  const ofKind = (wanted: ColumnKind) => columns.filter(({ id }) => kinds.get(id) === wanted).map(({ id }) => id);
  /** The findings know best: they carry a job made for this table. */
  const found = <Kind extends StepKind>(wanted: Kind): JobOf<Kind> | undefined => {
    const jobs = (report?.findings ?? []).flatMap(({ job, column: about }) => (job?.kind === wanted ? [{ job: job as JobOf<Kind>, about }] : []));
    return (column === null ? jobs[0] : jobs.find(({ about }) => about === column))?.job;
  };
  const all = column === null ? ("all" as const) : [column];
  const texts = ofKind("text");
  const first = column ?? texts[0] ?? columns[0]?.id ?? "";
  switch (kind) {
    case "letters":
      return { kind, columns: all };
    case "spaces":
      return { kind, columns: all, repeated: true, breaks: false, invisible: true };
    case "fillers":
      return { kind, columns: all, words: found("fillers")?.words ?? fillerWords };
    case "doubles":
      return { kind, columns: all, ignoreCase: true, ignoreSpaces: true, keep: "first" };
    case "case":
      return found("case") ?? { kind, columns: column === null ? [] : [column], mode: "title", onlyFlat: false };
    case "phones":
      return { ...(found("phones") ?? { kind, ...phoneDefaults }), columns: column === null ? ofKind("phone") : [column] };
    case "dates":
      return { ...(found("dates") ?? { kind, order: "auto", format: "iso", keepTime: true }), language, columns: column === null ? ofKind("date") : [column] };
    case "numbers":
      return { ...(found("numbers") ?? { kind, ...numberDefaults }), columns: column === null ? ofKind("number") : [column] };
    case "merge":
      return found("merge") ?? { kind, column: first, groups: [], loose: true };
    case "replace":
      return { kind, columns: all, find: "", replace: "", matchCase: false, wholeCell: false, pattern: false };
    case "fill":
      return { kind, columns: column === null ? [] : [column], from: "above", text: "" };
    case "filter":
      return { kind, column: first, test: "inList", value: "", values: [], matchCase: false, keep: true };
    case "sort":
      return { kind, by: [{ column: column ?? columns[0]?.id ?? "", down: false }] };
    case "layout":
      return { kind, columns, dropped: [] };
    case "split":
      return { kind, column: first, by: " ", at: "first", names: ["1", "2"].map((part) => `${columns.find(({ id }) => id === first)?.name ?? ""} ${part}`), keep: false };
    case "join": {
      const place = Math.max(0, columns.findIndex(({ id }) => id === first));
      const pair = columns.slice(Math.min(place, Math.max(0, columns.length - 2))).slice(0, 2);
      return { kind, columns: pair.map(({ id }) => id), by: " ", name: pair.map(({ name }) => name).join(" "), keep: false };
    }
    case "lookup":
      return { kind, column: column ?? columns[0]?.id ?? "", table: { id: "", name: "", key: "", keys: [], columns: [] }, loose: true, otherwise: "" };
    case "check":
      return { kind, columns: column === null ? [] : [column], test: "filled", values: [] };
  }
}

/** Conditions that compare with a day. */
export const byDay: readonly FilterTest[] = ["notBefore", "before"];
/** Conditions that compare with a number. */
export const byNumber: readonly FilterTest[] = ["greaterThan", "lessThan"];
/** Conditions that need nothing to compare with. */
export const withoutValue: readonly FilterTest[] = ["isEmpty", "isNotEmpty"];

/** Whether there is enough to try it out. */
export function isReady(job: Job): boolean {
  switch (job.kind) {
    case "phones":
      return job.columns.length > 0 && (job.style !== "pattern" || Boolean(job.pattern?.includes("#")));
    case "check":
      return job.columns.length > 0 && (job.test !== "inList" || job.values.some((value) => value.trim() !== ""));
    case "case":
    case "dates":
    case "numbers":
    case "fill":
    case "drop":
      return job.columns.length > 0 && (job.kind !== "fill" || job.from !== "text" || job.text !== "");
    case "join":
      return job.columns.length > 1 && job.name.trim() !== "";
    case "merge":
      return job.groups.length > 0;
    case "replace":
      return job.columns.length > 0 && (job.find !== "" || (job.wholeCell && job.replace !== ""));
    case "filter":
      if (job.test === "inList") return job.values.length > 0;
      if (byDay.includes(job.test)) return readDate(job.value) !== null;
      return withoutValue.includes(job.test) || (byNumber.includes(job.test) ? readNumber(job.value) !== null : job.value !== "");
    case "split":
      return job.by !== "" && job.names.some((name) => name.trim() !== "");
    case "lookup":
      return job.table.id !== "" && job.table.columns.length > 0;
    case "sort":
      return job.by.length > 0;
    case "fillers":
      return job.words.length > 0 && job.columns.length > 0;
    case "letters":
    case "spaces":
    case "doubles":
      return job.columns.length > 0;
    default:
      return true;
  }
}
