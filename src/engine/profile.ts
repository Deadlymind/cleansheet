/** What a column holds: its kind, how full it is, and how its values are spread. */
import { dayNumber, daysOf, habitsOf, likelyDay, readDate } from "./dates";
import { addUp, decimalIn, readNumber, toNumber } from "./numbers";
import { isMarkedPhone, looksLikePhone } from "./phones";
import { type Cells, countValues, isBlank } from "./table";

export type ColumnKind = "text" | "number" | "date" | "phone" | "email" | "web" | "yesno" | "code" | "empty";
/** One bar of a chart: how many cells lie between two values, or hold one. */
export type Bar = { from: string; to: string; count: number };
export type Profile = {
  rows: number;
  filled: number;
  distinct: number;
  kind: ColumnKind;
  /** How many filled cells really are of that kind. */
  fits: number;
  /** What the bars count: ranges on a scale, the most frequent values, or lengths when all values differ. */
  chart: "range" | "values" | "lengths";
  bars: readonly Bar[];
  /** Cells that none of the bars count. */
  rest: number;
  top: readonly { value: string; count: number }[];
  /** How the values are built: (999) 999-9999, with one value as an example. The most frequent first. */
  shapes: readonly { shape: string; count: number; example: string }[];
  shapeCount: number;
  /** Lowest and highest number, first and last day, or shortest and longest text. */
  ends: readonly [string, string] | null;
  /** From top to bottom, how much of each part of the column is filled: one entry for each row, or for each of 120 slices. */
  fill: readonly number[];
  /** For numbers. Null as well when they do not add up: some can be read in two ways, or they have different signs. */
  mean: number | null;
  sum: number | null;
  /** For numbers: the sign before the decimals, when the clear ones show it. */
  decimal: "." | "," | null;
  /** Numbers and dates that can be read in two ways. The chart takes the usual one. */
  open: number;
};

export const emailLike = /^[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@.,;<>()]{2,}$/;
const webLike = /^(?:https?:\/\/|www\.)\S+$/i;
const yesNo = new Set(["yes", "no", "y", "n", "true", "false", "ja", "nein", "oui", "non", "si", "sí", "sì", "sim", "não", "nee", "tak", "nie", "да", "нет", "так", "ні", "x"]);
const codeLike = /^(?=.*\d)[\p{L}\d][\p{L}\d._/#-]*$/u;
/** Headings of phone columns in the languages of the app, as whole words: "Hotel" is not one. */
const phoneWords =
  "phone|phones|telephone|cellphone|mobile|cell|tel|fax|whatsapp|telefon|telefonnummer|handy|handynummer|mobil|mobilnummer|téléphone|telephone|portable|tél|teléfono|telefono|móvil|movil|celular|cellulare|telefone|telemóvel|telefoon|mobiel|tlf|телефон|мобильный|мобільний|هاتف|جوال|फ़ोन|ফোন|điện thoại|電話|電話番号|전화|전화번호|电话|手机|فون";
const phoneHeading = new RegExp(`(?:^|[^\\p{L}])(?:${phoneWords})(?:[^\\p{L}]|$)`, "iu");
const isPhoneHeading = (heading: string): boolean => phoneHeading.test(heading.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2"));

/** The values of a column that say something, with how often they occur. Very long lists are thinned out evenly. */
function sampleOf(counts: ReadonlyMap<string, number>, most: number): [string, number][] {
  const filled = [...counts].filter(([value]) => !isBlank(value));
  if (filled.length <= most) return filled;
  const step = filled.length / most;
  return Array.from({ length: most }, (_, index) => filled[Math.floor(index * step)]);
}

/** Decides what kind of column this is. Most of the filled cells have to agree. */
export function kindOf(counts: ReadonlyMap<string, number>, heading = ""): { kind: ColumnKind; share: number } {
  const sample = sampleOf(counts, 1500);
  const total = sample.reduce((sum, [, count]) => sum + count, 0);
  if (!total) return { kind: "empty", share: 1 };
  const shareOf = (test: (value: string) => boolean): number => sample.reduce((sum, [value, count]) => sum + (test(value.trim()) ? count : 0), 0) / total;
  const enough = 0.7;
  const tests: [ColumnKind, (value: string) => boolean][] = [
    ["email", (value) => value.includes("@") && /^\S+@\S+$/.test(value)],
    ["web", (value) => webLike.test(value)],
    ["yesno", (value) => yesNo.has(value.toLowerCase())],
  ];
  for (const [kind, test] of tests) {
    const share = shareOf(test);
    if (share >= enough) return { kind, share };
  }
  const phones = shareOf(looksLikePhone);
  if (phones >= enough && (isPhoneHeading(heading) || shareOf(isMarkedPhone) >= 0.2)) return { kind: "phone", share: phones };
  const dates = shareOf((value) => readDate(value) !== null);
  if (dates >= enough) return { kind: "date", share: dates };
  const numbers = shareOf((value) => readNumber(value) !== null);
  if (numbers >= enough) return { kind: "number", share: numbers };
  const codes = shareOf((value) => codeLike.test(value));
  return codes >= enough ? { kind: "code", share: codes } : { kind: "text", share: 1 };
}

/** How a value is built. Texts are shortened to their words: "Aa Aa". */
export function shapeOf(value: string, kind: ColumnKind): string {
  const digits = value.trim().replace(/\d/g, "9");
  if (kind === "phone" || kind === "date" || kind === "code") return digits.replace(/\p{Lu}/gu, "A").replace(/[\p{Ll}\p{Lo}]/gu, "a");
  return digits
    .replace(/9+/g, "9")
    .replace(/\p{Lu}[\p{Lu}\p{M}]+/gu, "AA")
    .replace(/[\p{Ll}\p{Lo}][\p{Ll}\p{Lo}\p{M}'’]*/gu, "a")
    .replace(/\p{Lu}(?=a)/gu, "A")
    .replace(/(?:(?:Aa|a|AA) ){3,}(?:Aa|a|AA)/g, "Aa a …");
}

/** 1, 2, 2.5 or 5 times a power of ten, at least as large as asked. */
function roundStep(least: number): number {
  const power = 10 ** Math.floor(Math.log10(least));
  return ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= least * 0.999) ?? 10) * power;
}
const short = (value: number): string => String(Number(value.toPrecision(12)));

function numberBars(values: readonly [number, number][]): Bar[] {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  let round = true;
  for (const [value] of values) {
    if (value < low) low = value;
    if (value > high) high = value;
    round &&= Number.isInteger(value);
  }
  const single = round && high - low < 16;
  const step = single ? 1 : roundStep((high - low) / 12 || 1);
  const start = single ? low : Math.floor(low / step) * step;
  const bars: Bar[] = Array.from({ length: Math.max(1, Math.floor((high - start) / step + 1e-9) + 1) }, (_, index) => ({ from: short(start + index * step), to: short(single ? start + index : start + (index + 1) * step), count: 0 }));
  for (const [value, count] of values) bars[Math.min(bars.length - 1, Math.floor((value - start) / step + 1e-9))].count += count;
  return bars;
}

const iso = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10);
function dateBars(values: readonly [number, number][]): Bar[] {
  const low = values.reduce((least, [day]) => Math.min(least, day), Number.POSITIVE_INFINITY);
  const high = values.reduce((most, [day]) => Math.max(most, day), Number.NEGATIVE_INFINITY);
  if (high - low < 56) {
    const size = high - low < 16 ? 1 : 7;
    const bars: Bar[] = Array.from({ length: Math.floor((high - low) / size) + 1 }, (_, index) => ({ from: iso(low + index * size), to: iso(low + (index + 1) * size - 1), count: 0 }));
    for (const [day, count] of values) bars[Math.floor((day - low) / size)].count += count;
    return bars;
  }
  const monthOf = (day: number): number => {
    const date = new Date(day * 86_400_000);
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
  };
  const span = monthOf(high) - monthOf(low) + 1;
  const size = [1, 3, 6, 12, 24, 60, 120, 240, 600, 1200].find((months) => span / months <= 16) ?? 2400;
  const start = Math.floor(monthOf(low) / size) * size;
  const edge = (month: number): number => Date.UTC(Math.floor(month / 12), month % 12, 1) / 86_400_000;
  const bars: Bar[] = Array.from({ length: Math.floor((monthOf(high) - start) / size) + 1 }, (_, index) => ({ from: iso(edge(start + index * size)), to: iso(edge(start + (index + 1) * size) - 1), count: 0 }));
  for (const [day, count] of values) bars[Math.floor((monthOf(day) - start) / size)].count += count;
  return bars;
}

const slices = 120;
function fillOf(cells: Cells): number[] {
  const parts = Math.min(slices, cells.length);
  return Array.from({ length: parts }, (_, part) => {
    const [from, to] = [Math.floor((part * cells.length) / parts), Math.floor(((part + 1) * cells.length) / parts)];
    let filled = 0;
    for (let row = from; row < to; row += 1) if (!isBlank(cells[row])) filled += 1;
    return filled / (to - from);
  });
}

export function profileOf(cells: Cells, heading = "", counts: ReadonlyMap<string, number> = countValues(cells)): Profile {
  let filled = 0;
  let distinct = 0;
  const top: { value: string; count: number }[] = [];
  for (const [value, count] of counts) {
    if (isBlank(value)) continue;
    filled += count;
    distinct += 1;
    top.push({ value, count });
  }
  top.sort((a, b) => b.count - a.count);
  const { kind } = kindOf(counts, heading);
  const base = { rows: cells.length, filled, distinct, kind, fill: fillOf(cells), mean: null, sum: null, decimal: null, open: 0, ends: null } as const;
  if (kind === "empty") return { ...base, fits: 0, chart: "values", bars: [], rest: 0, top: [], shapes: [], shapeCount: 0 };

  const byShape = new Map<string, { shape: string; count: number; example: string }>();
  for (const { value, count } of top.length > 20_000 ? top.slice(0, 20_000) : top) {
    const shape = shapeOf(value, kind);
    const known = byShape.get(shape);
    if (known) known.count += count;
    else byShape.set(shape, { shape, count, example: value });
  }
  const shapes = [...byShape.values()].sort((a, b) => b.count - a.count);
  const common = { top: top.slice(0, 60), shapes: shapes.slice(0, 12), shapeCount: shapes.length };

  if (kind === "number") {
    const values: [number, number][] = [];
    const decimal = decimalIn(counts);
    let open = 0;
    for (const { value, count } of top) {
      const number = toNumber(value, decimal ?? ".");
      if (number === null) continue;
      values.push([number, count]);
      if (!decimal && readNumber(value)?.either) open += count;
    }
    const { sum, cells: fits } = addUp(counts, decimal);
    const bars = numberBars(values);
    const low = values.reduce((least, [value]) => Math.min(least, value), Number.POSITIVE_INFINITY);
    const high = values.reduce((most, [value]) => Math.max(most, value), Number.NEGATIVE_INFINITY);
    return { ...base, ...common, fits, chart: "range", bars, rest: filled - fits, ends: [short(low), short(high)], mean: sum === null ? null : sum / fits, sum, decimal, open };
  }
  if (kind === "date") {
    const habits = habitsOf(counts.keys());
    const values: [number, number][] = [];
    let open = 0;
    for (const { value, count } of top) {
      const read = readDate(value, true);
      if (!read) continue;
      values.push([dayNumber(likelyDay(read, habits)), count]);
      if (daysOf(read, habits, { order: "auto" }).length > 1) open += count;
    }
    const fits = values.reduce((sum, [, count]) => sum + count, 0);
    const bars = dateBars(values);
    const days = values.map(([day]) => day).sort((a, b) => a - b);
    return { ...base, ...common, fits, chart: "range", bars, rest: filled - fits, ends: [iso(days[0]), iso(days[days.length - 1])], open };
  }

  const fitting = kind === "email" ? (value: string) => emailLike.test(value.trim()) : kind === "phone" ? looksLikePhone : kind === "code" ? (value: string) => codeLike.test(value.trim()) : null;
  const fits = fitting ? top.reduce((sum, { value, count }) => sum + (fitting(value) ? count : 0), 0) : filled;
  let shortest = top[0].value;
  let longest = shortest;
  for (const { value } of top) {
    if (value.length < shortest.length) shortest = value;
    if (value.length > longest.length) longest = value;
  }
  const ends = [shortest, longest] as const;
  if (distinct === filled && filled > 12) {
    const lengths = new Map<number, number>();
    for (const { value, count } of top) lengths.set(value.trim().length, (lengths.get(value.trim().length) ?? 0) + count);
    return { ...base, ...common, fits, ends, chart: "lengths", bars: numberBars([...lengths]), rest: 0 };
  }
  const bars = top.slice(0, 12).map(({ value, count }) => ({ from: value, to: value, count }));
  return { ...base, ...common, fits, ends, chart: "values", bars, rest: filled - bars.reduce((sum, { count }) => sum + count, 0) };
}
