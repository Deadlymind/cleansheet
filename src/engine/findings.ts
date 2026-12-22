/**
 * Looks a table over and lists what is wrong with it. Every finding carries the job that mends it,
 * and its number is what that job changes on this very table.
 */
import { agreedOrder, type DateEvidence, readDate, weighDate } from "./dates";
import { hasLostLetters, mendLetters } from "./letters";
import { agreedDecimal, type NumberEvidence, numberDefaults, readNumber, weighNumber, writeNumber } from "./numbers";
import { cleanPhone, homeOf, looksLikePhone, phoneDefaults, type PhoneOptions } from "./phones";
import { emailLike, type Profile } from "./profile";
import { compareLimit, type Group, similarGroups } from "./similar";
import { changeCase, isFlat, trimSpaces } from "./spaces";
import { findBlankRows, findDoubles, type Job, run, type Unit } from "./steps";
import { type Cells, type Column, countValues, isBlank, type Table } from "./table";

export type FindingKind = "letters" | "spaces" | "breaks" | "fillers" | "blankRows" | "blankColumns" | "phones" | "dates" | "numbers" | "emails" | "case" | "similar" | "doubles" | "sameKey" | "strays" | "lost";
export type Sample = { before: string; after: string };
export type Finding = {
  /** The same as long as the problem is the same, so a tick in the list stays where it is. */
  id: string;
  kind: FindingKind;
  /** What mends it, or null when only a person can. */
  job: Job | null;
  /** The column it is about, or null when it is about the whole table. */
  column: string | null;
  /** In how many columns it was found. */
  columns: number;
  count: number;
  unit: Unit;
  /** Cells the job would leave alone because they can be read in two ways. */
  doubtful: number;
  /** In how many ways the values are written, or how many spellings there are too many. */
  ways: number;
  samples: readonly Sample[];
  /** Part of the wash unless somebody takes it out: nothing gets lost and nothing had to be guessed. */
  ticked: boolean;
};

/** The order in which a wash makes sense: letters before spellings, spellings before doubles. */
export const washOrder: readonly FindingKind[] = ["letters", "spaces", "breaks", "fillers", "blankRows", "blankColumns", "phones", "dates", "numbers", "emails", "case", "similar", "doubles", "sameKey", "strays", "lost"];

/** What people type into a cell that has nothing in it. Words that can also be an answer are left out: "none", "unknown". */
export const fillerWords: readonly string[] = ["n/a", "#n/a", "n.a.", "null", "(null)", "nil", "nan", "undefined", "-", "--", "---", "–", "—", ".", "..", "...", "?", "??"];
const fillers = new Set(fillerWords);

/** What was found in one column. Kept as long as the column does not change. */
export type ColumnReport = {
  letters: number;
  spaces: number;
  breaks: number;
  lost: number;
  fillers: Map<string, number>;
  samples: { letters: Sample[]; spaces: Sample[]; breaks: Sample[]; fillers: Sample[]; lost: Sample[] };
  /** Findings of this column alone. */
  own: Finding[];
};

const spaceOptions = { repeated: true, breaks: false, invisible: true } as const;
const most = 3;
const note = (samples: Sample[], before: string, after: string): void => {
  if (samples.length < most && before.length <= 60) samples.push({ before, after });
};

/** The way a value is written, apart from how many digits it has. */
const wayOf = (value: string): string => value.trim().replace(/\d+/g, "9").replace(/\p{L}+/gu, "a");

type Draft = Omit<Finding, "column" | "columns" | "unit" | "doubtful" | "ways" | "samples" | "ticked"> & Partial<Finding>;
const finding = (column: string | null, draft: Draft): Finding => ({ column, columns: 1, unit: "cells", doubtful: 0, ways: 1, samples: [], ticked: false, ...draft });

function phoneFinding(column: Column, counts: ReadonlyMap<string, number>): Finding | null {
  const { home, named } = homeOf(counts);
  // Without a single country code in the column, the numbers are only freed of their decoration.
  const options: PhoneOptions = named ? { ...phoneDefaults, home } : { ...phoneDefaults, style: "digits" };
  const ways = new Set<string>();
  const samples: Sample[] = [];
  let count = 0;
  let unread = 0;
  for (const [value, times] of counts) {
    if (isBlank(value) || !looksLikePhone(value)) continue;
    ways.add(wayOf(value));
    const after = cleanPhone(value, options);
    if (after === null) unread += times;
    else if (after !== value) {
      count += times;
      note(samples, value, after);
    }
  }
  if ((!count && !unread) || ways.size < 2) return null;
  return finding(column.id, { id: `phones:${column.id}`, kind: "phones", job: { kind: "phones", columns: [column.id], ...options }, count, doubtful: unread, ways: ways.size, samples, ticked: unread === 0 });
}

function dateFinding(column: Column, counts: ReadonlyMap<string, number>): Finding | null {
  const evidence: DateEvidence = { dayFirst: 0, monthFirst: 0 };
  const ways = new Set<string>();
  for (const [value, times] of counts) {
    if (isBlank(value)) continue;
    const read = readDate(value, true);
    if (!read) continue;
    ways.add(wayOf(value));
    weighDate(value, times, evidence);
  }
  if (ways.size < 2) return null;
  const job = { kind: "dates", columns: [column.id], order: "auto", format: "iso", language: "en", keepTime: true } as const;
  const done = run({ columns: [column], cells: [[...counts.keys()]], rows: [...counts.keys()].map((_, row) => row) }, { id: "try", ...job });
  const agreed = agreedOrder(evidence);
  const samples: Sample[] = [];
  let count = 0;
  let doubtful = 0;
  let place = 0;
  for (const [value, times] of counts) {
    const after = done.table.cells[0][place];
    place += 1;
    if (after !== value) {
      count += times;
      note(samples, value, after);
    } else if (!agreed && readDate(value, true)?.sure === false) doubtful += times;
  }
  if (!count && !doubtful) return null;
  return finding(column.id, { id: `dates:${column.id}`, kind: "dates", job, count, doubtful, ways: ways.size, samples, ticked: doubtful === 0 });
}

function numberFinding(column: Column, counts: ReadonlyMap<string, number>): Finding | null {
  const evidence: NumberEvidence = { dot: 0, comma: 0 };
  const units = new Set<string>();
  const ways = new Set<string>();
  for (const [value, times] of counts) {
    const read = readNumber(value);
    if (!read) continue;
    weighNumber(value, times, evidence);
    units.add(read.before || read.after);
    ways.add(value.trim().replace(/[\d\s'’]+/g, (digits) => (/[\s'’]\d/.test(digits) ? "9 9" : "9")).replace(/^-/, ""));
  }
  units.delete("");
  // Different currencies are part of the value. One and the same sign everywhere is only decoration.
  const options = { ...numberDefaults, units: units.size > 1 || units.has("%") };
  const agreed = agreedDecimal(evidence);
  const samples: Sample[] = [];
  let count = 0;
  let doubtful = 0;
  for (const [value, times] of counts) {
    const read = readNumber(value);
    if (!read) continue;
    const after = writeNumber(read, options, agreed);
    if (after === null) doubtful += times;
    else if (after !== value) {
      count += times;
      note(samples, value, after);
    }
  }
  // 12, 12.5 and -3 are written the same way: with nothing but digits.
  if (!count && !doubtful) return null;
  return finding(column.id, { id: `numbers:${column.id}`, kind: "numbers", job: { kind: "numbers", columns: [column.id], ...options }, count, doubtful, ways: ways.size, samples, ticked: doubtful === 0 && ways.size > 1 });
}

const cellsOf = ({ to, spellings }: Group): number => spellings.reduce((sum, { value, count }) => sum + (value === to ? 0 : count), 0);
/** The spellings of each group that somebody or the key has settled on. */
const only = (groups: readonly Group[], sure: boolean): Group[] => groups.map(({ to, spellings }) => ({ to, spellings: spellings.filter((spelling) => spelling.sure === sure && spelling.value !== to) })).filter(({ spellings }) => spellings.length > 0);
export const asMerge = (groups: readonly Group[]): { to: string; from: string[] }[] => groups.map(({ to, spellings }) => ({ to, from: spellings.map(({ value }) => value).filter((value) => value !== to) }));

/** Looks at one column. A generator, so that a long column can be looked at in pieces. */
export function* inspectColumn(column: Column, cells: Cells, profile: Profile, counts: ReadonlyMap<string, number> = countValues(cells)): Generator<void, ColumnReport> {
  const report: ColumnReport = { letters: 0, spaces: 0, breaks: 0, lost: 0, fillers: new Map(), samples: { letters: [], spaces: [], breaks: [], fillers: [], lost: [] }, own: [] };
  const { samples, own } = report;
  let seen = 0;
  let flat = 0;
  let careful = 0;
  let characters = 0;
  let strays = 0;
  let capitals = 0;
  const straySamples: Sample[] = [];
  const mailSamples: Sample[] = [];
  if (mendLetters(column.name) !== column.name) {
    report.letters += 1;
    note(samples.letters, column.name, mendLetters(column.name));
  }
  const isStray = strayTest(profile);
  for (const [value, count] of counts) {
    seen += 1;
    if (seen % 4096 === 0) yield;
    if (value === "") continue;
    const trimmed = trimSpaces(value, spaceOptions);
    if (trimmed !== value) {
      report.spaces += count;
      note(samples.spaces, value, trimmed);
    }
    if (/[\r\n\u2028\u2029]/.test(value.trim())) {
      report.breaks += count;
      note(samples.breaks, value, trimSpaces(value, { ...spaceOptions, breaks: true }));
    }
    if (hasLostLetters(value)) {
      report.lost += count;
      note(samples.lost, value, value);
    }
    const mended = mendLetters(value);
    if (mended !== value) {
      report.letters += count;
      note(samples.letters, value, mended);
    }
    if (isBlank(value)) continue;
    const word = trimmed.toLowerCase();
    if (fillers.has(word)) {
      report.fillers.set(word, (report.fillers.get(word) ?? 0) + count);
      note(samples.fillers, value, "");
      continue;
    }
    characters += value.length * count;
    if (profile.kind === "text" && !/\d/.test(value)) {
      if (isFlat(trimmed)) flat += count;
      else careful += count;
    }
    if (profile.kind === "email" && value !== value.toLowerCase()) {
      capitals += count;
      note(mailSamples, value, value.toLowerCase());
    }
    if (isStray?.(value)) {
      strays += count;
      note(straySamples, value, value);
    }
  }
  yield;

  const add = (one: Finding | null) => {
    if (one) own.push(one);
  };
  if (profile.kind === "phone") add(phoneFinding(column, counts));
  if (profile.kind === "date") add(dateFinding(column, counts));
  if (profile.kind === "number") add(numberFinding(column, counts));
  if (capitals) add(finding(column.id, { id: `emails:${column.id}`, kind: "emails", job: { kind: "case", columns: [column.id], mode: "lower", onlyFlat: false }, count: capitals, samples: mailSamples, ticked: true }));
  yield;

  // Names of places, people and things. Whole sentences are nobody's spelling.
  if (profile.kind === "text" && characters / Math.max(1, profile.filled) <= 48 && profile.distinct > 1) {
    const groups = profile.distinct <= compareLimit ? similarGroups(counts, profile.distinct / profile.filled <= 0.8) : similarGroups(counts, false);
    const spelled = groups.map((group) => ({ ...group, spellings: group.spellings.filter(({ value }) => !fillers.has(value.trim().toLowerCase())) })).filter(({ spellings }) => spellings.length > 1 && !onlySpaces(spellings.map(({ value }) => value)));
    const sure = only(spelled, true);
    const close = only(spelled, false);
    const chosen = sure.length ? sure : close;
    const inGroups = new Set(sure.flatMap(({ to, spellings }) => [to, ...spellings.map(({ value }) => value)]));
    if (chosen.length) {
      add(
        finding(column.id, {
          id: `similar:${column.id}`,
          kind: "similar",
          job: { kind: "merge", column: column.id, groups: asMerge(chosen), loose: sure.length > 0 },
          count: chosen.reduce((sum, group) => sum + cellsOf(group), 0),
          doubtful: sure.length ? close.reduce((sum, group) => sum + cellsOf(group), 0) : 0,
          ways: chosen.reduce((sum, { spellings }) => sum + spellings.length, 0),
          samples: chosen.slice(0, most).map(({ to, spellings }) => ({ before: spellings[0].value, after: to })),
          ticked: sure.length > 0,
        }),
      );
    }
    // Capitals that the spellings above already put right are not counted twice.
    let left = 0;
    const cases: Sample[] = [];
    for (const [value, count] of counts) {
      if (inGroups.has(value) || /\d/.test(value) || !isFlat(value.trim())) continue;
      const after = changeCase(value, "title", true);
      if (after === value) continue;
      left += count;
      note(cases, value, after);
    }
    if (left && careful >= 0.3 * (flat + careful)) add(finding(column.id, { id: `case:${column.id}`, kind: "case", job: { kind: "case", columns: [column.id], mode: "title", onlyFlat: true }, count: left, samples: cases }));
  }
  if (strays) add(finding(column.id, { id: `strays:${column.id}`, kind: "strays", job: null, count: strays, samples: straySamples }));
  return report;
}

/** Spellings that differ in nothing but spaces are found as spaces already. */
const onlySpaces = (values: readonly string[]): boolean => new Set(values.map((value) => trimSpaces(value, spaceOptions))).size === 1;

/** Tells which cells do not fit a column of this kind, or null when anything may stand in it. */
export function strayTest(profile: Pick<Profile, "kind">): ((value: string) => boolean) | null {
  const real = (fits: (value: string) => boolean) => (value: string) => !isBlank(value) && !fillers.has(value.trim().toLowerCase()) && !fits(value);
  if (profile.kind === "email") return real((value) => emailLike.test(value.trim()));
  if (profile.kind === "number") return real((value) => readNumber(value) !== null);
  if (profile.kind === "date") return real((value) => readDate(value, true) !== null);
  if (profile.kind === "phone") return real(looksLikePhone);
  return null;
}

/** Puts the reports of all columns together and adds what concerns whole rows. */
export function gather(table: Table, reports: readonly ColumnReport[], profiles: readonly Profile[]): Finding[] {
  const all: Finding[] = [];
  const over = (kind: "letters" | "spaces" | "breaks" | "lost", job: ((columns: string[]) => Job) | null, ticked: boolean) => {
    const hit = reports.flatMap((report, place) => (report[kind] ? [place] : []));
    if (!hit.length) return;
    const count = hit.reduce((sum, place) => sum + reports[place][kind], 0);
    all.push(finding(hit.length === 1 ? table.columns[hit[0]].id : null, { id: kind, kind, job: job ? job(hit.map((place) => table.columns[place].id)) : null, count, columns: hit.length, samples: hit.flatMap((place) => reports[place].samples[kind]).slice(0, most), ticked }));
  };
  over("letters", () => ({ kind: "letters", columns: "all" }), true);
  over("spaces", () => ({ kind: "spaces", columns: "all", ...spaceOptions }), true);
  over("breaks", (columns) => ({ kind: "spaces", columns, repeated: true, invisible: true, breaks: true }), false);
  over("lost", null, false);

  const filled = reports.flatMap((report, place) => (report.fillers.size ? [place] : []));
  if (filled.length) {
    const words = [...new Set(filled.flatMap((place) => [...reports[place].fillers.keys()]))];
    const count = filled.reduce((sum, place) => sum + [...reports[place].fillers.values()].reduce((a, b) => a + b, 0), 0);
    all.push(finding(filled.length === 1 ? table.columns[filled[0]].id : null, { id: "fillers", kind: "fillers", job: { kind: "fillers", columns: filled.map((place) => table.columns[place].id), words }, count, columns: filled.length, ways: words.length, samples: filled.flatMap((place) => reports[place].samples.fillers).slice(0, most), ticked: true }));
  }
  const blankColumns = profiles.filter((profile) => !profile.filled).length;
  if (blankColumns && blankColumns < table.columns.length && table.rows.length) all.push(finding(null, { id: "blankColumns", kind: "blankColumns", job: { kind: "blankColumns" }, count: blankColumns, unit: "columns", columns: blankColumns, ticked: true }));
  for (const report of reports) all.push(...report.own);

  const blankRows = findBlankRows(table).count;
  if (blankRows) all.push(finding(null, { id: "blankRows", kind: "blankRows", job: { kind: "blankRows" }, count: blankRows, unit: "rows", ticked: true }));
  const doubles = { kind: "doubles", columns: "all", ignoreCase: true, ignoreSpaces: true, keep: "first" } as const;
  const same = findDoubles(table, doubles).count;
  if (same) all.push(finding(null, { id: "doubles", kind: "doubles", job: doubles, count: same, unit: "rows", ticked: true }));
  // An address or a number that should stand for one row, but stands in several.
  profiles.forEach((profile, place) => {
    if ((profile.kind !== "email" && profile.kind !== "code") || profile.filled < 8 || profile.distinct / profile.filled < 0.85 || profile.distinct === profile.filled) return;
    const id = table.columns[place].id;
    const job = { kind: "doubles", columns: [id], ignoreCase: true, ignoreSpaces: true, keep: "fullest" } as const;
    const changed = findDoubles(table, job).count;
    if (changed > same) all.push(finding(id, { id: `sameKey:${id}`, kind: "sameKey", job, count: changed, unit: "rows" }));
  });
  return all.sort((a, b) => washOrder.indexOf(a.kind) - washOrder.indexOf(b.kind));
}

/** Everything at once, for small tables and for tests. */
export function inspect(table: Table, profiles: readonly Profile[]): Finding[] {
  const reports = table.columns.map((column, place) => {
    const work = inspectColumn(column, table.cells[place], profiles[place]);
    let step = work.next();
    while (!step.done) step = work.next();
    return step.value;
  });
  return gather(table, reports, profiles);
}
