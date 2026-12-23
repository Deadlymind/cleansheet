/**
 * Looks a table over and lists what is wrong with it. Every finding carries the job that mends it,
 * and its number is what that job changes on this very table.
 */
import { readDate } from "./dates";
import { isFiller } from "./fillers";
import { hasLostLetters, isGarbled, mendLetters } from "./letters";
import { decimalIn, numberDefaults, readNumber, writeNumber } from "./numbers";
import { cleanPhone, homeOf, looksLikePhone, phoneDefaults, type PhoneOptions } from "./phones";
import { emailLike, type Profile } from "./profile";
import { compareLimit, type Group, similarGroups, smallKey } from "./similar";
import { breaksOnly, changeCase, isFlat, strayOnly, trimSpaces } from "./spaces";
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
  /** For phone numbers: how many do not say their country although others do. */
  open?: number;
  /** For numbers: the currency that comes off. */
  sign?: string;
  /** In how many ways the values are written, or how many spellings there are too many. */
  ways: number;
  samples: readonly Sample[];
  /** Part of the wash unless somebody takes it out: nothing gets lost and nothing had to be guessed. */
  ticked: boolean;
};

/** The order in which a wash makes sense: letters before spellings, spellings before doubles. */
export const washOrder: readonly FindingKind[] = ["letters", "spaces", "breaks", "fillers", "blankRows", "blankColumns", "phones", "dates", "numbers", "emails", "case", "similar", "doubles", "sameKey", "strays", "lost"];

/** What was found in one column. Kept as long as the column does not change. */
export type ColumnReport = {
  /** The whole column was garbled, so that doubtful cells are too. */
  garbled: boolean;
  letters: number;
  spaces: number;
  breaks: number;
  lost: number;
  fillers: Map<string, number>;
  samples: { letters: Sample[]; spaces: Sample[]; breaks: Sample[]; fillers: Sample[]; lost: Sample[] };
  /** Findings of this column alone. */
  own: Finding[];
};

const most = 3;
const note = (samples: Sample[], before: string, after: string): void => {
  if (samples.length < most && before.length <= 60) samples.push({ before, after });
};

/** The way a value is written, apart from how many digits it has. */
const wayOf = (value: string): string => value.trim().replace(/\d+/g, "9").replace(/\p{L}+/gu, "a");

const totalOf = (counts: ReadonlyMap<string, number> | undefined): number => [...(counts?.values() ?? [])].reduce((sum, count) => sum + count, 0);

type Draft = Omit<Finding, "column" | "columns" | "unit" | "doubtful" | "ways" | "samples" | "ticked"> & Partial<Finding>;
const finding = (column: string | null, draft: Draft): Finding => ({ column, columns: 1, unit: "cells", doubtful: 0, ways: 1, samples: [], ticked: false, ...draft });

function phoneFinding(column: Column, counts: ReadonlyMap<string, number>): Finding | null {
  const { home, named, open } = homeOf(counts);
  // Where nothing says which country the numbers belong to, they are only freed of their decoration.
  const options: PhoneOptions = named && (home || !open) ? { ...phoneDefaults, home } : { ...phoneDefaults, style: "digits" };
  const ways = new Set<string>();
  const samples: Sample[] = [];
  let count = 0;
  let unread = 0;
  for (const [value, times] of counts) {
    if (isBlank(value)) continue;
    const phone = looksLikePhone(value);
    if (phone) ways.add(wayOf(value));
    const after = cleanPhone(value, options);
    if (after === null) unread += phone ? times : 0;
    else if (after !== value) {
      count += times;
      note(samples, value, after);
    }
  }
  if ((!count && !unread) || ways.size < 2) return null;
  return finding(column.id, {
    id: `phones:${column.id}`,
    kind: "phones",
    job: { kind: "phones", columns: [column.id], ...options },
    count,
    doubtful: unread,
    ways: ways.size,
    samples,
    ticked: unread === 0,
    ...(named && open && !home && { open }),
  });
}

function dateFinding(column: Column, counts: ReadonlyMap<string, number>): Finding | null {
  const ways = new Set<string>();
  for (const value of counts.keys()) if (!isBlank(value) && readDate(value, true)) ways.add(wayOf(value));
  if (ways.size < 2) return null;
  const job = { kind: "dates", columns: [column.id], order: "auto", format: "iso", language: "en", keepTime: true } as const;
  const values = [...counts.keys()];
  const { table, left } = run({ columns: [column], cells: [values], rows: values.map((_, row) => row) }, { id: "try", ...job });
  const samples: Sample[] = [];
  let count = 0;
  values.forEach((value, place) => {
    const after = table.cells[0][place];
    if (after === value) return;
    count += counts.get(value) ?? 0;
    note(samples, value, after);
  });
  const doubtful = [...(left?.get(column.id)?.doubtful.keys() ?? [])].reduce((sum, value) => sum + (counts.get(value) ?? 0), 0);
  if (!count && !doubtful) return null;
  return finding(column.id, { id: `dates:${column.id}`, kind: "dates", job, count, doubtful, ways: ways.size, samples, ticked: doubtful === 0 });
}

function numberFinding(column: Column, counts: ReadonlyMap<string, number>): Finding | null {
  const units = new Set<string>();
  const ways = new Set<string>();
  const samples: Sample[] = [];
  /** (212) can be money that somebody owes, or an area code. */
  let unclear = false;
  for (const value of counts.keys()) {
    const read = readNumber(value);
    if (!read) continue;
    units.add(read.before || read.after);
    ways.add(value.trim().replace(/[\d\s'’]+/g, (digits) => (/[\s'’]\d/.test(digits) ? "9 9" : "9")).replace(/^-/, ""));
    if (unclear || !/^(?:\(\d+\)|\d+-)$/.test(value.trim())) continue;
    unclear = true;
    note(samples, value, `-${read.whole}`);
  }
  units.delete("");
  // Different currencies are part of the value, and so is a percent sign. One and the same currency everywhere can come off.
  const options = { ...numberDefaults, units: units.size > 1 || units.has("%") || units.has("‰") };
  const sign = options.units ? undefined : [...units][0];
  const agreed = decimalIn(counts);
  let count = 0;
  let doubtful = 0;
  for (const [value, times] of counts) {
    const read = readNumber(value);
    if (!read) continue;
    const after = writeNumber(read, options, agreed);
    if (after === null) doubtful += times;
    else if (after !== value) {
      count += times;
      if (value !== samples[0]?.before) note(samples, value, after);
    }
  }
  // 12, 12.5 and -3 are written the same way: with nothing but digits.
  if (!count && !doubtful) return null;
  return finding(column.id, {
    id: `numbers:${column.id}`,
    kind: "numbers",
    job: { kind: "numbers", columns: [column.id], ...options },
    count,
    doubtful,
    ways: ways.size,
    samples,
    ticked: doubtful === 0 && ways.size > 1 && !unclear,
    ...(sign && { sign }),
  });
}

const cellsOf = ({ to, spellings }: Group): number => spellings.reduce((sum, { value, count }) => sum + (value === to ? 0 : count), 0);
/** The spellings of each group that somebody or the key has settled on. */
const only = (groups: readonly Group[], sure: boolean): Group[] => groups.map(({ to, spellings }) => ({ to, spellings: spellings.filter((spelling) => spelling.sure === sure && spelling.value !== to) })).filter(({ spellings }) => spellings.length > 0);
export const asMerge = (groups: readonly Group[]): { to: string; from: string[] }[] => groups.map(({ to, spellings }) => ({ to, from: spellings.map(({ value }) => value).filter((value) => value !== to) }));

/** Looks at one column. A generator, so that a long column can be looked at in pieces. */
export function* inspectColumn(column: Column, cells: Cells, profile: Profile, counts: ReadonlyMap<string, number> = countValues(cells)): Generator<void, ColumnReport> {
  const garbled = isGarbled([column.name, ...counts.keys()]);
  const report: ColumnReport = { garbled, letters: 0, spaces: 0, breaks: 0, lost: 0, fillers: new Map(), samples: { letters: [], spaces: [], breaks: [], fillers: [], lost: [] }, own: [] };
  const { samples, own } = report;
  let seen = 0;
  let flat = 0;
  let careful = 0;
  let characters = 0;
  let strays = 0;
  let capitals = 0;
  let onlyMails = true;
  const cases = { count: 0, alone: 0, samples: [] as Sample[] };
  const straySamples: Sample[] = [];
  const mailSamples: Sample[] = [];
  const heading = mendLetters(column.name, garbled);
  if (heading !== column.name) {
    report.letters += 1;
    note(samples.letters, column.name, heading);
  }
  const isStray = strayTest(profile);
  for (const [value, count] of counts) {
    seen += 1;
    if (seen % 4096 === 0) yield;
    if (value === "") continue;
    const trimmed = trimSpaces(value, strayOnly);
    if (trimmed !== value) {
      report.spaces += count;
      note(samples.spaces, value, trimmed);
    }
    const joined = trimSpaces(value, breaksOnly);
    if (joined !== value) {
      report.breaks += count;
      note(samples.breaks, value, joined);
    }
    if (hasLostLetters(value)) {
      report.lost += count;
      note(samples.lost, value, value);
    }
    const mended = mendLetters(value, garbled);
    if (mended !== value) {
      report.letters += count;
      note(samples.letters, value, mended);
    }
    if (isBlank(value)) continue;
    if (isFiller(value)) {
      const word = trimmed.toLowerCase();
      report.fillers.set(word, (report.fillers.get(word) ?? 0) + count);
      note(samples.fillers, value, "");
      continue;
    }
    characters += value.length * count;
    if (profile.kind === "text" && !/\d/.test(value)) {
      if (isFlat(trimmed)) flat += count;
      else careful += count;
    }
    if (profile.kind === "email") {
      const low = changeCase(value, "lower", false);
      if (low !== value) {
        capitals += count;
        onlyMails &&= value.includes("@");
        note(mailSamples, value, low);
      }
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
  if (capitals) add(finding(column.id, { id: `emails:${column.id}`, kind: "emails", job: { kind: "case", columns: [column.id], mode: "lower", onlyFlat: false }, count: capitals, samples: mailSamples, ticked: onlyMails }));
  yield;

  // Names of places, people and things. Whole sentences are nobody's spelling.
  if (profile.kind === "text" && characters / Math.max(1, profile.filled) <= 48 && profile.distinct > 1) {
    const groups = profile.distinct <= compareLimit ? similarGroups(counts, profile.distinct / profile.filled <= 0.8) : similarGroups(counts, false);
    const spelled = groups.map((group) => ({ ...group, spellings: group.spellings.filter(({ value }) => !isFiller(value)) })).filter(({ spellings }) => spellings.length > 1 && !onlySpaces(spellings.map(({ value }) => value)));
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
    for (const [value, count] of counts) {
      if (isBlank(value) || isFiller(value)) continue;
      const after = changeCase(value, "title", true);
      if (after === value) continue;
      cases.count += count;
      // Worth a word of its own only when the spellings above do not put it right anyway.
      if (inGroups.has(value) || /\d/.test(value)) continue;
      cases.alone += count;
      note(cases.samples, value, after);
    }
    if (cases.alone && careful >= 0.3 * (flat + careful)) add(finding(column.id, { id: `case:${column.id}`, kind: "case", job: { kind: "case", columns: [column.id], mode: "title", onlyFlat: true }, count: cases.count, samples: cases.samples }));
  }
  if (strays) add(finding(column.id, { id: `strays:${column.id}`, kind: "strays", job: null, count: strays, samples: straySamples }));
  return report;
}

/** Spellings that differ in nothing but spaces are found as spaces already. */
const onlySpaces = (values: readonly string[]): boolean => new Set(values.map((value) => trimSpaces(value, strayOnly))).size === 1;

/** Tells which cells do not fit a column of this kind, or null when anything may stand in it. */
export function strayTest(profile: Pick<Profile, "kind">): ((value: string) => boolean) | null {
  const real = (fits: (value: string) => boolean) => (value: string) => !isBlank(value) && !isFiller(value) && !fits(value);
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
  over("spaces", () => ({ kind: "spaces", columns: "all", ...strayOnly }), true);
  over("breaks", (columns) => ({ kind: "spaces", columns, ...breaksOnly }), false);
  over("lost", null, false);

  const filled = reports.flatMap((report, place) => (report.fillers.size ? [place] : []));
  if (filled.length) {
    const words = [...new Set(filled.flatMap((place) => [...reports[place].fillers.keys()]))];
    const count = filled.reduce((sum, place) => sum + totalOf(reports[place].fillers), 0);
    all.push(finding(filled.length === 1 ? table.columns[filled[0]].id : null, { id: "fillers", kind: "fillers", job: { kind: "fillers", columns: filled.map((place) => table.columns[place].id), words }, count, columns: filled.length, ways: words.length, samples: filled.flatMap((place) => reports[place].samples.fillers).slice(0, most), ticked: true }));
  }
  const blankColumns = profiles.filter((profile) => !profile.filled).length;
  if (blankColumns && blankColumns < table.columns.length && table.rows.length) all.push(finding(null, { id: "blankColumns", kind: "blankColumns", job: { kind: "blankColumns" }, count: blankColumns, unit: "columns", columns: blankColumns, ticked: true }));
  for (const report of reports) all.push(...report.own);

  const blankRows = findBlankRows(table).count;
  if (blankRows) all.push(finding(null, { id: "blankRows", kind: "blankRows", job: { kind: "blankRows" }, count: blankRows, unit: "rows", ticked: true }));
  // Rows that only differ in capitals are doubles, unless one of them has 10 MW and the other 10 mW.
  const rows = { columns: "all", ignoreCase: true, ignoreSpaces: true, keep: "first" } as const;
  const ignoreCase = findDoubles(table, rows).count === findDoubles(table, rows, smallKey).count;
  const doubles = { kind: "doubles", ...rows, ignoreCase } as const;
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
