/** Dates written in different ways, read without guessing in silence. */

/** Which part of 03/04/2026 comes first. "auto" asks the other dates of the column. */
export type DayOrder = "auto" | "day" | "month";
export type DateFormat = "iso" | "dmy/" | "mdy/" | "dmy." | "dmy-" | "long";
export const dateFormats: readonly DateFormat[] = ["iso", "dmy/", "mdy/", "dmy.", "dmy-", "long"];

export type DateRead =
  /** There is only one way to read it. */
  | { sure: true; year: number; month: number; day: number; time: string; serial?: boolean }
  /** 03/04/2026: two numbers that could both be the month. */
  | { sure: false; year: number; first: number; second: number; time: string };

const plain = (word: string): string => word.toLowerCase().normalize("NFD").replace(/[\p{M}.]/gu, "").replace(/ı/g, "i");
const english = "january february march april may june july august september october november december".split(" ");
const englishDays = "monday tuesday wednesday thursday friday saturday sunday".split(" ");
/** Other languages whose names of months are read too. */
const languages = ["de", "fr", "es", "it", "pt", "nl", "pl", "tr", "ru", "uk", "id", "sv", "da", "nb", "cs", "ro", "fi", "hu"];

type Names = { months: Map<string, number>; days: Set<string> };
let foreign: Names | undefined;
/** The names as the browser knows them, long and short. Built when a column first needs them. */
function foreignNames(): Names {
  if (foreign) return foreign;
  const months = new Map<string, number>();
  const clash = new Set<string>();
  const days = new Set<string>();
  for (const language of languages) {
    for (const width of ["long", "short"] as const) {
      const alone = new Intl.DateTimeFormat(language, { month: width, timeZone: "UTC" });
      // Slavic languages write the month differently next to a day.
      const inside = new Intl.DateTimeFormat(language, { day: "numeric", month: width, timeZone: "UTC" });
      for (let month = 0; month < 12; month += 1) {
        const date = new Date(Date.UTC(2024, month, 15));
        for (const name of [alone.format(date), inside.formatToParts(date).find((part) => part.type === "month")?.value ?? ""]) {
          const key = plain(name);
          if (key.length < 3 || /\d/.test(key)) continue;
          if (months.has(key) && months.get(key) !== month + 1) clash.add(key);
          else months.set(key, month + 1);
        }
      }
      const weekday = new Intl.DateTimeFormat(language, { weekday: width, timeZone: "UTC" });
      for (let day = 1; day <= 7; day += 1) days.add(plain(weekday.format(new Date(Date.UTC(2024, 0, day)))));
    }
  }
  for (const key of clash) months.delete(key);
  foreign = { months, days };
  return foreign;
}

/** The number of a month from its name, or 0. */
function monthOf(name: string): number {
  const key = plain(name);
  if (key.length < 3) return 0;
  const at = english.findIndex((month) => month === key || month.slice(0, 3) === key || (month === "september" && key === "sept"));
  return at >= 0 ? at + 1 : (foreignNames().months.get(key) ?? 0);
}
const isWeekday = (name: string): boolean => {
  const key = plain(name);
  return englishDays.some((day) => day === key || (key.length >= 3 && key.length <= 4 && day.startsWith(key))) || foreignNames().days.has(key);
};

const clock = String.raw`(?:[T,\s]\s*(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*([ap])?\.?m?\.?\s*(?:Z|UTC|GMT|[+-]\d{2}:?\d{2})?)?`;
const year = String.raw`(\d{4}|['’]?\d{2})`;
const patterns = {
  yearFirst: new RegExp(`^(\\d{4})[-/.\\s](\\d{1,2})[-/.\\s](\\d{1,2})${clock}$`, "i"),
  numbers: new RegExp(`^(\\d{1,2})([-/.\\s])\\s?(\\d{1,2})[-/.\\s]\\s?${year}\\.?${clock}$`, "i"),
  dayName: new RegExp(`^(\\d{1,2})(?:st|nd|rd|th|er|º|\\.)?[\\s\\-/.]*(?:de |of |d')?\\s*(\\p{L}[\\p{L}\\p{M}]+\\.?)[\\s\\-/.,]*(?:de |del )?\\s*${year}\\.?${clock}$`, "iu"),
  nameDay: new RegExp(`^(\\p{L}[\\p{L}\\p{M}]+\\.?)[\\s\\-/.]*(\\d{1,2})(?:st|nd|rd|th)?,?[\\s\\-/.]+${year}${clock}$`, "iu"),
  yearName: new RegExp(`^(\\d{4})[\\s\\-/.]+(\\p{L}[\\p{L}\\p{M}]+\\.?)[\\s\\-/.]+(\\d{1,2})${clock}$`, "iu"),
};

const fullYear = (text: string): number => {
  const value = Number(text.replace(/\D/g, ""));
  return text.replace(/\D/g, "").length === 4 ? value : value + (value < 50 ? 2000 : 1900);
};
const daysIn = (yearNumber: number, month: number): number => new Date(Date.UTC(yearNumber, month, 0)).getUTCDate();
const exists = (yearNumber: number, month: number, day: number): boolean => yearNumber >= 1000 && yearNumber < 3000 && month >= 1 && month <= 12 && day >= 1 && day <= daysIn(yearNumber, month);

/** "14:05" or "14:05:30" from the parts of a clock time. Null when there is no such time. */
function timeOf(hour?: string, minute?: string, second?: string, half?: string): string | null {
  if (hour === undefined) return "";
  let value = Number(hour);
  if (half) {
    if (value < 1 || value > 12) return null;
    value = (value % 12) + (half.toLowerCase() === "p" ? 12 : 0);
  }
  if (value > 23 || Number(minute) > 59 || Number(second ?? 0) > 59) return null;
  return `${String(value).padStart(2, "0")}:${minute}${second ? `:${second}` : ""}`;
}

/** Reads one date. `inDates` is true inside a column of dates, where 45733 can be one too (that is how Excel counts days). */
export function readDate(value: string, inDates = false): DateRead | null {
  let text = value.trim().replace(/[\u00a0\u202f\s]+/g, " ");
  if (text.length < 6 || text.length > 48 || !/\d/.test(text)) return inDates ? readSerial(text) : null;
  text = text.replace(/(\d)\s*[年년]\s*/, "$1-").replace(/(\d)\s*[月월]\s*/, "$1-").replace(/(\d)\s*[日일]/, "$1");
  // "Mon, 3 Mar 2025" says nothing more with its weekday.
  const weekday = /^(\p{L}{2,14})\.?,?\s+(?=\S*\d|\p{L}+\.?\s\d)/u.exec(text);
  if (weekday && !monthOf(weekday[1]) && isWeekday(weekday[1])) text = text.slice(weekday[0].length);

  const sure = (y: number, month: number, day: number, time: string | null): DateRead | null => (time !== null && exists(y, month, day) ? { sure: true, year: y, month, day, time } : null);

  let hit = patterns.yearFirst.exec(text);
  if (hit) return sure(Number(hit[1]), Number(hit[2]), Number(hit[3]), timeOf(hit[4], hit[5], hit[6], hit[7]));

  hit = patterns.numbers.exec(text);
  if (hit) {
    const [first, second, y] = [Number(hit[1]), Number(hit[3]), fullYear(hit[4])];
    const time = timeOf(hit[5], hit[6], hit[7], hit[8]);
    const dayFirst = exists(y, second, first);
    const monthFirst = exists(y, first, second);
    if (time === null || (!dayFirst && !monthFirst)) return null;
    // Dots are only used in countries that put the day first.
    if (dayFirst && (!monthFirst || first === second || hit[2] === ".")) return sure(y, second, first, time);
    if (!dayFirst) return sure(y, first, second, time);
    return { sure: false, year: y, first, second, time };
  }

  hit = patterns.dayName.exec(text);
  if (hit) return sure(fullYear(hit[3]), monthOf(hit[2]), Number(hit[1]), timeOf(hit[4], hit[5], hit[6], hit[7]));
  hit = patterns.nameDay.exec(text);
  if (hit) return sure(fullYear(hit[3]), monthOf(hit[1]), Number(hit[2]), timeOf(hit[4], hit[5], hit[6], hit[7]));
  hit = patterns.yearName.exec(text);
  if (hit) return sure(Number(hit[1]), monthOf(hit[2]), Number(hit[3]), timeOf(hit[4], hit[5], hit[6], hit[7]));

  if (!inDates) return null;
  const packed = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  return packed ? sure(Number(packed[1]), Number(packed[2]), Number(packed[3]), "") : readSerial(text);
}

/** Excel stores a date as the number of days since the end of 1899. Exports sometimes show that number. */
function readSerial(text: string): DateRead | null {
  if (!/^\d{5}$/.test(text)) return null;
  const days = Number(text);
  if (days < 18264 || days > 73050) return null;
  const date = new Date(Date.UTC(1899, 11, 30 + days));
  return { sure: true, year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), time: "", serial: true };
}

/** How the clear dates of a column are written. */
export type DateEvidence = { dayFirst: number; monthFirst: number };

export function weighDate(value: string, count: number, evidence: DateEvidence): void {
  const hit = patterns.numbers.exec(value.trim());
  if (!hit) return;
  if (Number(hit[1]) > 12) evidence.dayFirst += count;
  else if (Number(hit[3]) > 12) evidence.monthFirst += count;
}

/** The order all clear dates agree on, or null when there are none or they disagree. */
export function agreedOrder({ dayFirst, monthFirst }: DateEvidence): "day" | "month" | null {
  if (dayFirst && !monthFirst) return "day";
  return monthFirst && !dayFirst ? "month" : null;
}

export type Day = { year: number; month: number; day: number; time: string };

/** One day, once the order is settled. */
export const settle = (read: DateRead, order: "day" | "month"): Day =>
  read.sure ? read : { year: read.year, month: order === "day" ? read.second : read.first, day: order === "day" ? read.first : read.second, time: read.time };

const longDates = new Map<string, Intl.DateTimeFormat>();
export function writeDate({ year: y, month, day, time }: Day, format: DateFormat, language: string, keepTime: boolean): string {
  const two = (value: number) => String(value).padStart(2, "0");
  let text: string;
  if (format === "iso") text = `${y}-${two(month)}-${two(day)}`;
  else if (format === "mdy/") text = `${two(month)}/${two(day)}/${y}`;
  else if (format === "long") {
    let writer = longDates.get(language);
    if (!writer) {
      writer = new Intl.DateTimeFormat(language === "en" ? "en-GB" : language, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn", calendar: "gregory" });
      longDates.set(language, writer);
    }
    text = writer.format(new Date(Date.UTC(y, month - 1, day)));
  } else text = [two(day), two(month), y].join(format.at(-1));
  return time && keepTime ? `${text} ${time}` : text;
}

/** Days since 1970, for sorting and for charts. */
export const dayNumber = ({ year: y, month, day }: Day): number => Date.UTC(y, month - 1, day) / 86_400_000;
