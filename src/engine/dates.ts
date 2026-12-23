/** Dates written in different ways, read without guessing in silence. */

/** Which part of 03/04/2026 comes first. "auto" asks the other dates of the column. */
export type DayOrder = "auto" | "day" | "month";
/** What 45 stands for at the end of a date: 1945 or 2045. "auto" asks the other dates of the column. */
export type Century = "auto" | "1900" | "2000";
export type DateFormat = "iso" | "dmy/" | "mdy/" | "dmy." | "dmy-" | "long";
export const dateFormats: readonly DateFormat[] = ["iso", "dmy/", "mdy/", "dmy.", "dmy-", "long"];

export type DateRead = {
  /** With `short`, only its last two digits are known. */
  year: number;
  short: boolean;
  /** "14:05:30.25+02:00", or as much of it as there is. */
  time: string;
} & (
  | { sure: true; month: number; day: number }
  /** 03/04/2026: two numbers that could both be the month. */
  | { sure: false; first: number; second: number; dots: boolean }
);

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

const clock = String.raw`(?:[T,\s]\s*(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?\s*([ap])?\.?m?\.?\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?)?`;
const year = String.raw`(\d{4}|['’]?\d{2})`;
const patterns = {
  yearFirst: new RegExp(`^(\\d{4})[-/.\\s](\\d{1,2})[-/.\\s](\\d{1,2})${clock}$`, "i"),
  numbers: new RegExp(`^(\\d{1,2})([-/.\\s])\\s?(\\d{1,2})[-/.\\s]\\s?${year}\\.?${clock}$`, "i"),
  dayName: new RegExp(`^(\\d{1,2})(?:st|nd|rd|th|er|º|\\.)?[\\s\\-/.]*(?:de |of |d')?\\s*(\\p{L}[\\p{L}\\p{M}]+\\.?)[\\s\\-/.,]*(?:de |del )?\\s*${year}\\.?${clock}$`, "iu"),
  nameDay: new RegExp(`^(\\p{L}[\\p{L}\\p{M}]+\\.?)[\\s\\-/.]*(\\d{1,2})(?:st|nd|rd|th)?,?[\\s\\-/.]+${year}${clock}$`, "iu"),
  yearName: new RegExp(`^(\\d{4})[\\s\\-/.]+(\\p{L}[\\p{L}\\p{M}]+\\.?)[\\s\\-/.]+(\\d{1,2})${clock}$`, "iu"),
};

const lengthOf = (yearNumber: number, month: number): number => new Date(Date.UTC(yearNumber, month, 0)).getUTCDate();
const exists = (yearNumber: number, month: number, day: number): boolean => yearNumber >= 1000 && yearNumber < 3000 && month >= 1 && month <= 12 && day >= 1 && day <= lengthOf(yearNumber, month);

/** "14:05", "14:05:30.25" or "14:05+02:00" from the parts of a clock time. Null when there is no such time. */
function timeOf([hour, minute, second, fraction, half, zone]: readonly (string | undefined)[]): string | null {
  if (hour === undefined) return "";
  let value = Number(hour);
  if (half) {
    if (value < 1 || value > 12) return null;
    value = (value % 12) + (half.toLowerCase() === "p" ? 12 : 0);
  }
  if (value > 23 || Number(minute) > 59 || Number(second ?? 0) > 59) return null;
  const place = zone ? (/^[a-z]/i.test(zone) ? "Z" : zone.replace(/^(.\d\d)(\d\d)$/, "$1:$2")) : "";
  return `${String(value).padStart(2, "0")}:${minute}${second ? `:${second}` : ""}${fraction ? `.${fraction}` : ""}${place}`;
}

/** Reads one date. `inDates` is true inside a column of dates, where 45733 can be one too (that is how Excel counts days). */
export function readDate(value: string, inDates = false): DateRead | null {
  let text = value.trim().replace(/[\u00a0\u202f\s]+/g, " ");
  if (text.length < 6 || text.length > 48 || !/\d/.test(text)) return inDates ? readSerial(text) : null;
  text = text.replace(/(\d)\s*[年년]\s*/, "$1-").replace(/(\d)\s*[月월]\s*/, "$1-").replace(/(\d)\s*[日일]/, "$1");
  // "Mon, 3 Mar 2025" says nothing more with its weekday.
  const weekday = /^(\p{L}{2,14})\.?,?\s+(?=\S*\d|\p{L}+\.?\s\d)/u.exec(text);
  if (weekday && !monthOf(weekday[1]) && isWeekday(weekday[1])) text = text.slice(weekday[0].length);

  /** A date from the texts of its parts, if there is such a day. Two digits stand for a year in either century. */
  const dated = (yearText: string, month: number, day: number, time: string | null): DateRead | null => {
    const digits = yearText.replace(/\D/g, "");
    const short = digits.length < 4;
    if (time === null || !(short ? [1900, 2000] : [0]).some((century) => exists(century + Number(digits), month, day))) return null;
    return { sure: true, year: Number(digits), short, month, day, time };
  };

  let hit = patterns.yearFirst.exec(text);
  if (hit) return dated(hit[1], Number(hit[2]), Number(hit[3]), timeOf(hit.slice(4)));

  hit = patterns.numbers.exec(text);
  if (hit) {
    const [first, second, time] = [Number(hit[1]), Number(hit[3]), timeOf(hit.slice(5))];
    const dayFirst = dated(hit[4], second, first, time);
    const monthFirst = dated(hit[4], first, second, time);
    if (!dayFirst || !monthFirst || first === second) return dayFirst ?? monthFirst;
    const { year: y, short } = dayFirst;
    return { sure: false, year: y, short, first, second, dots: hit[2] === ".", time: dayFirst.time };
  }

  hit = patterns.dayName.exec(text);
  if (hit) return dated(hit[3], monthOf(hit[2]), Number(hit[1]), timeOf(hit.slice(4)));
  hit = patterns.nameDay.exec(text);
  if (hit) return dated(hit[3], monthOf(hit[1]), Number(hit[2]), timeOf(hit.slice(4)));
  hit = patterns.yearName.exec(text);
  if (hit) return dated(hit[1], monthOf(hit[2]), Number(hit[3]), timeOf(hit.slice(4)));

  if (!inDates) return null;
  const packed = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  return packed ? dated(packed[1], Number(packed[2]), Number(packed[3]), "") : readSerial(text);
}

/** Excel stores a date as the number of days since the end of 1899. Exports sometimes show that number. */
function readSerial(text: string): DateRead | null {
  if (!/^\d{5}$/.test(text)) return null;
  const days = Number(text);
  if (days < 18264 || days > 73050) return null;
  const date = new Date(Date.UTC(1899, 11, 30 + days));
  return { sure: true, year: date.getUTCFullYear(), short: false, month: date.getUTCMonth() + 1, day: date.getUTCDate(), time: "" };
}

/** What the clear dates of a column say about the others. */
export type Habits = {
  /** Which comes first, day or month. Null when no date shows it, or when they disagree. */
  order: "day" | "month" | null;
  /** The same for dates with dots. People write those where the day comes first, unless this column shows otherwise. */
  dotted: "day" | "month" | null;
  /** All dates in numbers have dots. */
  onlyDots: boolean;
  /** The first and the last year that are certain. */
  years: readonly [number, number] | null;
};

const spread = (years: readonly number[]): readonly [number, number] | null => (years.length ? [years.reduce((a, b) => Math.min(a, b)), years.reduce((a, b) => Math.max(a, b))] : null);

export function habitsOf(values: Iterable<string>): Habits {
  const seen = { plain: { any: false, day: false, month: false }, dotted: { any: false, day: false, month: false } };
  const written: number[] = [];
  const short: number[] = [];
  for (const value of values) {
    const hit = patterns.numbers.exec(value.trim());
    if (hit) {
      const kind = seen[hit[2] === "." ? "dotted" : "plain"];
      kind.any = true;
      if (Number(hit[1]) > 12) kind.day = true;
      else if (Number(hit[3]) > 12) kind.month = true;
    }
    const read = readDate(value);
    if (read) (read.short ? short : written).push(read.year);
  }
  const agreed = ({ day, month }: { day: boolean; month: boolean }) => (day === month ? null : day ? "day" : "month");
  return {
    order: agreed(seen.plain),
    dotted: seen.dotted.day || seen.dotted.month ? agreed(seen.dotted) : "day",
    onlyDots: seen.dotted.any && !seen.plain.any,
    // 1930 to 1949 are the only years of which two digits do not tell the century today.
    years: spread(written) ?? spread(short.flatMap((two) => (two < 30 ? [2000 + two] : two > 49 ? [1900 + two] : []))),
  };
}

/** The years that two digits can stand for in a column with these years. */
function yearsFor(two: number, years: Habits["years"]): number[] {
  const [old, young] = [1900 + two, 2000 + two];
  const usual = two < 30 ? young : two > 49 ? old : null;
  if (!years) return usual ? [usual] : [old, young];
  const away = (one: number) => Math.max(years[0] - one, one - years[1], 0);
  const near = away(old) < away(young) ? old : young;
  const sure =
    // The other century has to be clearly further away.
    Math.abs(away(old) - away(young)) >= 20 &&
    // Nothing speaks against a year between the others. Outside of them it has to be the usual one, or a little earlier: 45 beside 2024 may be somebody's birthday.
    (!away(near) || usual === near || (!usual && (near === old || away(near) <= 10)));
  return sure ? [near] : [old, young];
}

/** What somebody has decided for a column. "auto" goes by its other dates, and `usual` steps in when they do not say. */
export type DateWish = { order: DayOrder; usual?: "day" | "month"; century?: Century };
export type Day = { year: number; month: number; day: number; time: string };

/** All days a date can mean: one when it is clear, or when the column or somebody has settled it. */
export function daysOf(read: DateRead, habits: Habits, { order, usual, century = "auto" }: DateWish): Day[] {
  const { time, short, year: two } = read;
  const wished = order === "auto" ? null : order;
  // Who says that 03/04 starts with the month does not speak of 03.04 further down, unless there is nothing else.
  const settled = read.sure ? null : read.dots && !habits.onlyDots ? (habits.dotted ?? wished ?? usual) : (wished ?? (read.dots ? habits.dotted : habits.order) ?? usual);
  const parts = read.sure ? [[read.month, read.day]] : [...(settled === "month" ? [] : [[read.second, read.first]]), ...(settled === "day" ? [] : [[read.first, read.second]])];
  const daysIn = (years: readonly number[]): Day[] => years.flatMap((one) => parts.flatMap(([month, day]) => (exists(one, month, day) ? [{ year: one, month, day, time }] : [])));
  if (!short) return daysIn([two]);
  const days = daysIn(century === "auto" ? yearsFor(two, habits.years) : [(century === "1900" ? two < 30 : two < 50) ? 2000 + two : 1900 + two]);
  // The 29th of February 00 is a day in 2000, but not in 1900.
  return days.length ? days : daysIn([1900 + two, 2000 + two]);
}

/** For sorting and for charts every date needs one place. Where nothing decides, the day comes first and 45 is 1945, as in Excel. */
export const likelyDay = (read: DateRead, habits: Habits): Day => daysOf(read, habits, { order: "auto", usual: "day" })[0];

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
/** The same with the time of day. 10:00 in Karachi comes before 10:00 in London. */
export function moment(day: Day): number {
  const [, hour = "0", minute = "0", second = "0", sign, zoneHour = "0", zoneMinute = "0"] = /^(\d\d):(\d\d)(?::(\d\d(?:\.\d+)?))?(?:Z|([+-])(\d\d):(\d\d))?$/.exec(day.time) ?? [];
  const zone = (Number(zoneHour) * 60 + Number(zoneMinute)) * (sign === "-" ? -1 : 1);
  return dayNumber(day) + (Number(hour) * 60 + Number(minute) + Number(second) / 60 - zone) / 1440;
}
