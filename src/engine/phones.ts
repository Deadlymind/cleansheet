/**
 * Phone numbers in one shape. A number never becomes a number type on the way,
 * so leading zeros cannot get lost.
 */
import { readDate } from "./dates";

export type PhoneOptions = {
  /** "world" writes +442079460123, which works from everywhere. "digits" keeps what people dial at home, "pattern" writes it in the shape of `pattern`. */
  style: "world" | "digits" | "pattern";
  /** For "world" and "pattern": the country of numbers that do not name one, without "+". Empty when unknown. */
  home: string;
  /** For "pattern": where each digit of a number from home goes, for example "(###) ###-####". */
  pattern?: string;
  /** For "digits": country codes to take off, without "+", for example ["1", "44"]. */
  codes: readonly string[];
  /** For "digits": also take off a code written without "+" or "00" when the rest is exactly this long. 0 switches it off. */
  bareLength: number;
  /** For "digits": put a 0 in front after a code was taken off (+44 7911… becomes 07911…). */
  addZero: boolean;
  /** For "digits": keep the "+" of numbers from other countries. */
  keepPlus: boolean;
  /** Drop "ext. 204" and "x204". Otherwise they stay as " ext 204". */
  dropExtension: boolean;
};

export const phoneDefaults: PhoneOptions = { style: "world", home: "", codes: [], bareLength: 0, addZero: false, keepPlus: true, dropExtension: false };

/** Country calling codes, as handed out by the International Telecommunication Union. */
const callingCodes = new Set(
  ("1 7 20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98 " +
    "211 212 213 216 218 220 221 222 223 224 225 226 227 228 229 230 231 232 233 234 235 236 237 238 239 240 241 242 243 244 245 246 247 248 249 250 251 252 253 254 255 256 257 258 " +
    "260 261 262 263 264 265 266 267 268 269 290 291 297 298 299 350 351 352 353 354 355 356 357 358 359 370 371 372 373 374 375 376 377 378 380 381 382 383 385 386 387 389 " +
    "420 421 423 500 501 502 503 504 505 506 507 508 509 590 591 592 593 594 595 596 597 598 599 670 672 673 674 675 676 677 678 679 680 681 682 683 685 686 687 688 689 690 691 692 " +
    "800 808 850 852 853 855 856 870 880 881 882 883 886 888 960 961 962 963 964 965 966 967 968 970 971 972 973 974 975 976 977 979 992 993 994 995 996 998").split(" "),
);
/** In Italy, San Marino, Ivory Coast and the Congo the first zero is part of the number, also from abroad. */
const keepsZero = new Set(["39", "378", "225", "242"]);

type Plan = {
  /** What is dialled in front of a number inside the country: a zero in most of them. */
  front: string;
  /** Numbers are often written without `front`, as mobile numbers are in India. */
  bare: boolean;
  /** How many digits a number has without it. */
  least: number;
  most: number;
};
/** The plans of the countries most numbers come from, as code:front:digits. A ? stands for numbers that are often written without the front. */
const plans = new Map<string, Plan>(
  (
    "1:1?:10 7:8?:10 20:0:8-10 27:0:9 30::10 31:0:9 32:0:8-9 33:0:9 34::9 36:06:8-9 39::6-11 40:0:9 41:0:9 43:0:6-13 44:0:9-10 45::8 46:0:7-9 47::8 48:0?:9 49:0:6-11 " +
    "51:0?:8-9 52::10 54:0?:10-11 55:0?:10-11 56::9 57::10 58:0:10 60:0:8-10 61:0:9 62:0:8-12 63:0:8-10 64:0:8-10 65::8 66:0:8-9 81:0:9-10 82:0:8-10 84:0:9-10 86:0?:10-11 " +
    "90:0?:10 91:0?:10 92:0:9-10 94:0:9 98:0:10 212:0:9 213:0:8-9 216::8 225::10 234:0:8-10 254:0:7-9 351::9 353:0:7-9 354::7 358:0:6-10 359:0:7-9 371::8 372::7-8 380:0:9 381:0:7-9 " +
    "385:0:8-9 386:0:8 420::9 421:0:9 502::8 503::8 504::8 505::8 506::8 507::7-8 852::8 853::8 880:0:8-10 886:0:8-9 961:0:7-8 962:0:8-9 965::8 966:0:8-9 971:0:8-9 972:0:8-9 973::8 974::8 " +
    "977:0:8-10 994:0:9 995:0:9"
  )
    .split(" ")
    .map((entry) => {
      const [code, front, size] = entry.split(":");
      const [least, most = least] = size.split("-");
      return [code, { front: front.replace("?", ""), bare: front === "" || front.endsWith("?"), least: Number(least), most: Number(most) }];
    }),
);
const planOf = (code: string): Plan => plans.get(code) ?? { front: "0", bare: false, least: 6, most: 15 - code.length };

/** Whether these digits can be a number inside this country, without what is dialled in front of it. */
function fits(number: string, code: string): boolean {
  const { least, most } = planOf(code);
  if (number.length < least || number.length > most) return false;
  if (code === "1") return /^[2-9]/.test(number);
  // Italian numbers begin with a zero, or with a 3 when they are mobile.
  if (code === "39") return /^(?:0|3\d{8,9}$|8)/.test(number);
  // In Argentina 15 stands in front of a mobile number whose area is missing.
  if (code === "54" && number.startsWith("15")) return false;
  return keepsZero.has(code) || !number.startsWith("0");
}

/** Digits in groups of three, three and four, as people write them in North America. */
const americanGroups = /^\s*\(?[2-9]\d\d\)?[\s.-]+\d{3}[\s.-]+\d{4}\s*$/;

/**
 * The number inside its country, or null when it is none there or when it can be read in two ways: 49 30 1234567
 * may be a Berlin number with its country code, or one from a place whose area code begins with 4930.
 */
function insideOf(main: string, digits: string, code: string): string | null {
  const { front } = planOf(code);
  if (code !== "1" && front && americanGroups.test(main)) return null;
  const ways = new Set([front && digits.startsWith(front) ? digits.slice(front.length) : "", digits, digits.startsWith(code) ? digits.slice(code.length) : ""].filter((number) => fits(number, code)));
  return ways.size === 1 ? [...ways][0] : null;
}

/** The country code that international digits start with, or an empty text. */
export function countryCode(digits: string): string {
  for (let length = 1; length <= 3; length += 1) if (callingCodes.has(digits.slice(0, length))) return digits.slice(0, length);
  return "";
}

/** Reads "1, +44; 0091" as ["44", "91", "1"], longest first. */
export function readCodes(text: string): string[] {
  const codes = text
    .split(/[\s,;]+/)
    .map((part) => part.replace(/^(\+|00)/, "").replace(/\D/g, ""))
    .filter((part) => part.length > 0 && part.length <= 4);
  return [...new Set(codes)].sort((a, b) => b.length - a.length);
}

/** Words that may stand in front of a number. Any other word means that this is more than a number. */
const label = /^\s*(?:tel|telephone|phone|mobile|mob|cell|fax|office|home|work|t|m|p|f)\b[.:]*\s*/i;
const extensionAt = /\s*(?:ext\.?|extension|x|#)\s*(\d{1,6})\s*$/i;
const signs = /^[\s(]*\+?[\d\s().\-/\u2010-\u2013]+$/;
/** Amounts are made of the same signs: 1234567.89 and 1.234.567. */
const amount = /^\d+\.\d{1,3}$|^\d{1,2}(?:\.\d{3})+$/;
const count = (text: string): number => text.replace(/\D/g, "").length;

type Taken = { main: string; digits: string; world: boolean; extension: string };
/** The number in pieces: its digits, whether it says its country, and an extension. Null when it is not one phone number. */
function take(raw: string): Taken | null {
  let main = raw.replace(label, "").trim();
  let extension = "";
  const found = extensionAt.exec(main);
  if (found && /\d/.test(main.slice(0, found.index))) {
    extension = found[1];
    main = main.slice(0, found.index);
  }
  if (!signs.test(main) || amount.test(main) || readDate(main)) return null;
  // Two numbers in one cell: 555-0101 / 555-0102. In 030 / 1234567 only the area code is held apart.
  const parts = main.split(/[\r\n/]+/).map(count);
  if (parts.filter((size) => size >= (/\s\/|\/\s|[\r\n]/.test(main) ? 5 : 7)).length > 1) return null;
  const plus = /^[^\d]*\+/.test(main);
  // "+44 (0) 20 7946 0958": the zero in brackets is only dialled inside the country.
  const inner = main.replace(/\(\s*0\s*\)/g, plus || /^\D*00/.test(main) ? "" : "0");
  let digits = inner.replace(/\D/g, "");
  let world = plus;
  if (!world && digits.startsWith("00") && digits.length >= 10 && countryCode(digits.slice(2))) {
    world = true;
    digits = digits.slice(2);
  }
  // No number in the world is longer than fifteen digits. Cards and accounts are.
  return digits.length < 5 || digits.length > 15 ? null : { main, digits, world, extension };
}

const withExtension = (number: string, extension: string, { dropExtension }: PhoneOptions): string => (extension && !dropExtension ? `${number} ext ${extension}` : number);

/** Country and number, or null when nobody can say which country it belongs to. */
function placeOf({ main, digits, world }: Taken, home: string): { code: string; number: string } | null {
  let known = world ? digits : "";
  // How people in North America dial another country.
  if (!known && home === "1" && digits.startsWith("011") && digits.length >= 11) known = digits.slice(3);
  if (!known) {
    const number = home ? insideOf(main, digits, home) : null;
    return number === null ? null : { code: home, number };
  }
  const code = countryCode(known);
  if (!code) return null;
  const rest = known.slice(code.length);
  const number = rest.startsWith("0") && !keepsZero.has(code) ? rest.slice(1) : rest;
  // Every number in North America has ten digits.
  return code === "1" ? (number.length === 10 ? { code, number } : null) : number.length < 5 ? null : { code, number };
}

/** Puts the digits where the pattern has a #. Null when there are more or fewer of them. */
function fill(number: string, code: string, pattern: string): string | null {
  const places = pattern.split("#").length - 1;
  const { front } = planOf(code);
  const digits = places === number.length ? number : code !== "1" && places === front.length + number.length ? front + number : null;
  if (!digits) return null;
  let next = 0;
  return pattern.replace(/#/g, () => digits[next++]);
}

function toDigits({ digits, world, extension }: Taken, options: PhoneOptions): string {
  const code = options.codes.find((one) => digits.startsWith(one) && (world ? digits.length > one.length : options.bareLength > 0 && digits.length === one.length + options.bareLength));
  let number = code ? digits.slice(code.length) : world && options.keepPlus ? `+${digits}` : digits;
  if (code && options.addZero && !number.startsWith("0")) number = `0${number}`;
  return withExtension(number, extension, options);
}

/** The number in its new shape, or null when it cannot be one and should stay as it is. */
export function cleanPhone(raw: string, options: PhoneOptions): string | null {
  const taken = take(raw);
  if (!taken) return null;
  if (options.style === "digits") return toDigits(taken, options);
  const place = placeOf(taken, options.home);
  if (!place) return null;
  const { code, number } = place;
  if (options.style === "world" || code !== options.home) return withExtension(`+${code}${number}`, taken.extension, options);
  const written = fill(number, code, options.pattern ?? "");
  return written === null ? null : withExtension(written, taken.extension, options);
}

/** Whether a text can be a phone number. Plain digits also pass, so ask a whole column rather than one cell. */
export function looksLikePhone(value: string): boolean {
  const taken = take(value);
  return taken !== null && taken.digits.length >= 7;
}

/**
 * True for a number that shows itself to be one: a plus, an area code in brackets or with a zero in front, or the groups
 * of North America. Article numbers and those of books also have gaps and hyphens, so others need a heading that says it.
 */
export function isMarkedPhone(value: string): boolean {
  const taken = take(value);
  if (!taken || taken.digits.length < 7) return false;
  return taken.world || /^\s*tel/i.test(value) || /^\(\d{2,5}\)\s*\d/.test(taken.main) || (taken.digits.length > 8 && /^0\d{1,5}[\s/.-]+\d/.test(taken.main)) || americanGroups.test(taken.main.replace(/^1[\s.-]+/, ""));
}

/** The pattern that people in this country know from their own numbers. */
export function usualPattern(code: string): string {
  const known: Record<string, string> = {
    "1": "(###) ###-####", "7": "8 (###) ###-##-##", "31": "0## ### ####", "33": "0# ## ## ## ##", "34": "### ### ###", "39": "### ### ####", "41": "0## ### ## ##", "44": "0#### ######", "45": "## ## ## ##",
    "47": "### ## ###", "48": "### ### ###", "55": "(##) #####-####", "61": "0### ### ###", "90": "0### ### ## ##", "91": "##### #####", "351": "### ### ###", "420": "### ### ###", "421": "0### ### ###",
  };
  return known[code] ?? "### ### ####";
}

export type Home = {
  /** The country a column is at home in, without "+". Empty when the numbers do not prove it. */
  home: string;
  /** Cells whose number names its country, and those that leave it open. */
  named: number;
  open: number;
};
/**
 * Finds the country of the numbers that do not name one. A list from Berlin often holds plain German numbers and a few
 * from abroad with their code, so the codes alone say nothing. They count when the others are written the way people
 * write them in that country, and begin like the numbers that do name it.
 */
export function homeOf(values: Iterable<[value: string, count: number]>): Home {
  const votes = new Map<string, number>();
  const starts = new Set<string>();
  const others: { taken: Taken; times: number }[] = [];
  let named = 0;
  let open = 0;
  const vote = (code: string, number: string, times: number) => {
    votes.set(code, (votes.get(code) ?? 0) + times);
    starts.add(`${code} ${number.slice(0, 3)}`);
    named += times;
  };
  for (const [value, times] of values) {
    const taken = take(value);
    if (!taken || taken.digits.length < 7) continue;
    const place = taken.world ? placeOf(taken, "") : null;
    if (place) vote(place.code, place.number, times);
    // 1-212-555-0143 says as clearly as +1 where it belongs. 13812345678 is a mobile number in China.
    else if (/^\D*1[\s.(-]+\(?[2-9]\d\d\D/.test(taken.main) && taken.digits.length === 11) vote("1", taken.digits.slice(1), times);
    else if (!taken.world) {
      others.push({ taken, times });
      open += times;
    }
  }
  const [best] = [...votes].sort((a, b) => b[1] - a[1]);
  if (!best || best[1] < named * 0.6) return { home: "", named, open };
  const [code] = best;
  const { front, bare } = planOf(code);
  let near = 0;
  let all = 0;
  for (const { taken, times } of others) {
    const number = insideOf(taken.main, taken.digits, code);
    if (number === null) continue;
    const usual = code === "1" ? americanGroups.test(taken.main) || /^\D*1?\d{10}\D*$/.test(taken.main) : bare ? !americanGroups.test(taken.main) : taken.digits.startsWith(front);
    if (!usual) return { home: "", named, open };
    all += times;
    if (starts.has(`${code} ${number.slice(0, 3)}`)) near += times;
  }
  // Every fourth number from a place that is known already is no accident.
  const proven = open === 0 || (all > 0 && (near * 4 >= all || best[1] >= Math.max(3, 2 * all)));
  return { home: proven ? code : "", named, open };
}
