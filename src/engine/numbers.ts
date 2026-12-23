/**
 * Numbers written in different ways. They are read and written as digits, never as
 * floating point, so 0.10 and 12345678901234.56 come out as they went in.
 */
export type NumberRead = {
  whole: string;
  /** Digits after the decimal sign, or null when there is none. */
  part: string | null;
  minus: boolean;
  /** "$", "EUR " or "%", as written. */
  before: string;
  after: string;
  exponent: string;
  /** For 1,234 and 1.234: the only sign could group thousands or start the decimals. */
  either: "." | "," | null;
  /** The minus is written as brackets or behind the number, as accountants do. An area code such as (212) looks the same. */
  odd: boolean;
};

const symbols = "$€£¥₹₽₺₩₫฿₴₪₦₱¢";
let currencies: RegExp | undefined;
/** Names of currencies in capitals, such as EUR, and the short forms people write. */
function currencyNames(): RegExp {
  currencies ??= new RegExp(`^(?:${Intl.supportedValuesOf("currency").join("|")}|R\\$|US\\$|kr\\.?|zł|Kč|Ft|lei|TL|Fr\\.)$`);
  return currencies;
}
const isUnit = (text: string): boolean => text === "" || text === "%" || text === "‰" || (text.length === 1 && symbols.includes(text)) || currencyNames().test(text);

/** Digits in groups of three, or the Indian way (12,34,567). */
const grouped = (text: string, sign: string): boolean => {
  const groups = text.split(sign);
  return groups[0].length > 0 && groups[0].length <= 3 && (groups[groups.length - 1].length === 3) && groups.slice(1, -1).every((group) => group.length === 3 || group.length === 2);
};

/** Reads one number, or returns null for anything that is not one: codes such as 00042 stay text. */
export function readNumber(value: string): NumberRead | null {
  let text = value.trim();
  if (text === "" || text.length > 40 || !/\d/.test(text)) return null;
  let minus = false;
  let odd = false;
  // Accountants put what is owed in brackets: (5.00), ($5.00) or $(5.00).
  const brackets = /^([^()\d]*)\(([^()]+)\)$/.exec(text);
  if (brackets) {
    minus = true;
    odd = true;
    text = (brackets[1] + brackets[2]).trim();
  }
  const parts = /^([^\d.,+\-−]*)([+\-−]?)\s*([^\d.,+\-−]*)([\d.,][\d.,\s'’\u00a0\u2009\u202f]*?)(e[+-]?\d{1,3})?\s*([^\d.,]*?)(-?)$/i.exec(text);
  if (!parts) return null;
  const [, front, sign, middle, digits, exponent = "", back, last] = parts;
  const before = (front + middle).trim();
  const after = back.trim();
  if (!isUnit(before) || !isUnit(after) || (before && after)) return null;
  if (sign === "-" || sign === "−" || last === "-") minus = true;
  if (last === "-") odd = true;

  let core = digits.trim();
  // +4420… is a phone number.
  if (sign === "+" && core.length > 7 && /^\d+$/.test(core)) return null;
  const finish = (whole: string, part: string | null, either: "." | "," | null): NumberRead | null => {
    // 00042 is a code, and more than fifteen digits are an account or a card.
    if ((whole.length > 1 && whole.startsWith("0")) || whole.length + (part?.length ?? 0) > 15) return null;
    return { whole, part, minus, before, after, exponent, either, odd };
  };

  if (/[\s'’]/.test(core)) {
    // 1 234,56 and 1'234.56: the gaps must fall between groups of three.
    if (!/^\d{1,3}(?:[\s'’]\d{3})+(?:[.,]\d+)?$/.test(core)) return null;
    core = core.replace(/[\s'’]/g, "");
    const at = core.search(/[.,]/);
    return finish(at < 0 ? core : core.slice(0, at), at < 0 ? null : core.slice(at + 1), null);
  }
  const commas = core.split(",").length - 1;
  const dots = core.split(".").length - 1;
  if (commas && dots) {
    const decimal = core.lastIndexOf(",") > core.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "." : ",";
    if (core.split(decimal).length > 2) return null;
    const [whole, part] = core.split(decimal);
    return grouped(whole, group) ? finish(whole.replaceAll(group, ""), part, null) : null;
  }
  if (commas > 1 || dots > 1) {
    const group = commas ? "," : ".";
    return grouped(core, group) ? finish(core.replaceAll(group, ""), null, null) : null;
  }
  if (commas || dots) {
    const mark = commas ? "," : ".";
    const [whole, part] = core.split(mark);
    if (!whole && !part) return null;
    const open = part.length === 3 && /^[1-9]\d{0,2}$/.test(whole);
    return finish(whole || "0", part, open ? mark : null);
  }
  return finish(core, null, null);
}

export type NumberFormat = {
  /** What a lone sign before three digits means (1,234). "auto" asks the other numbers of the column. */
  reading: "auto" | "." | ",";
  decimal: "." | ",";
  thousands: "" | "," | "." | " " | "'";
  /** Digits after the decimal sign, or null to keep what is there. */
  places: number | null;
  /** Keep "$", "EUR" and "%". */
  units: boolean;
};

export const numberDefaults: NumberFormat = { reading: "auto", decimal: ".", thousands: "", places: null, units: false };

type NumberEvidence = { dot: number; comma: number };
/** Counts numbers that show which sign starts the decimals. */
function weighNumber(value: string, count: number, evidence: NumberEvidence): void {
  const read = readNumber(value);
  if (!read || read.either) return;
  const text = value.replace(/[^\d.,]/g, "");
  const commas = text.split(",").length - 1;
  const dots = text.split(".").length - 1;
  // Two or more of one sign group thousands, so the other one starts the decimals.
  if (read.part === null ? commas > 1 : text.lastIndexOf(".") > text.lastIndexOf(",")) evidence.dot += count;
  else if (read.part === null ? dots > 1 : text.lastIndexOf(",") > text.lastIndexOf(".")) evidence.comma += count;
}
function agreedDecimal({ dot, comma }: NumberEvidence): "." | "," | null {
  if (dot && !comma) return ".";
  return comma && !dot ? "," : null;
}
/** Which sign starts the decimals in a column: the one that all its clear numbers agree on. */
export function decimalIn(counts: Iterable<readonly [value: string, count: number]>): "." | "," | null {
  const evidence: NumberEvidence = { dot: 0, comma: 0 };
  for (const [value, count] of counts) weighNumber(value, count, evidence);
  return agreedDecimal(evidence);
}

/** Rounds digits, halves away from zero, without leaving text. */
function round(whole: string, part: string, places: number): [string, string] {
  if (part.length <= places) return [whole, part.padEnd(places, "0")];
  const digits = BigInt(whole + part.slice(0, places)) + (part.charCodeAt(places) >= 53 ? BigInt(1) : BigInt(0));
  const text = digits.toString().padStart(places + 1, "0");
  return places ? [text.slice(0, -places), text.slice(-places)] : [text, ""];
}

/** The number in its new form, or null when it could be read in two ways and nobody has decided. */
export function writeNumber(read: NumberRead, format: NumberFormat, agreed: "." | "," | null): string | null {
  let { whole, part } = read;
  if (read.either) {
    const decimal = format.reading === "auto" ? agreed : format.reading;
    if (!decimal) return null;
    if (decimal !== read.either) {
      whole += part ?? "";
      part = null;
    }
  }
  if (format.places !== null && !read.exponent) [whole, part] = round(whole, part ?? "", format.places);
  if (format.thousands) whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, format.thousands);
  const zero = !/[1-9]/.test(whole + (part ?? ""));
  let text = `${read.minus && !zero ? "-" : ""}${whole}${part ? format.decimal + part : ""}${read.exponent}`;
  if (format.units) {
    if (read.before) text = read.before.length > 1 ? `${read.before} ${text}` : text.startsWith("-") ? `-${read.before}${text.slice(1)}` : read.before + text;
    if (read.after) text = read.after === "%" ? `${text}%` : `${text} ${read.after}`;
  }
  return text;
}

/**
 * The value of a number for sorting, comparing and adding up. `decimal` is what the column has shown to be the sign
 * before the decimals. Without it 1,234 has no value: it may be a thousand or a little more than one.
 */
export function toNumber(value: string, decimal: "." | "," | null): number | null {
  const read = readNumber(value);
  if (!read || (read.either && !decimal)) return null;
  const { whole, part, exponent, minus, either } = read;
  const number = Number((either && either !== decimal ? `${whole}${part ?? ""}` : `${whole}.${part || "0"}`) + exponent);
  return Number.isFinite(number) ? (minus ? -number : number) : null;
}

/** Numbers added up. `sum` is null when there is none, when one can be read in two ways, or when they do not belong together. */
export type Total = { sum: number | null; cells: number };
/** Dollars and euros do not add up, and neither do 10% and 7. A number without a sign counts as the same currency. */
export function addUp(counts: Iterable<readonly [value: string, count: number]>, decimal: "." | "," | null): Total {
  const units = new Set<string>();
  let sum = 0;
  let cells = 0;
  let clear = true;
  for (const [value, count] of counts) {
    const read = readNumber(value);
    if (!read) continue;
    const number = toNumber(value, decimal);
    units.add(read.before || read.after);
    cells += count;
    if (number === null) clear = false;
    else sum += number * count;
  }
  const named = [...units].filter(Boolean);
  const alike = named.length < 2 && !(units.has("") && (units.has("%") || units.has("‰")));
  return { sum: cells && clear && alike ? sum : null, cells };
}
