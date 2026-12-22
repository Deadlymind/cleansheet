/**
 * Phone numbers in one shape. A number never becomes a number type on the way,
 * so leading zeros cannot get lost.
 */
export type PhoneOptions = {
  /** "world" writes +442079460123, which works from everywhere. "digits" keeps what people dial at home. */
  style: "world" | "digits";
  /** For "world": the country of numbers that do not name one, without "+". Empty when unknown. */
  home: string;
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
/** Italy, San Marino and the Vatican keep the first zero in numbers from abroad. */
const keepsZero = new Set(["39", "378"]);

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

const extensionAt = /\s*(?:ext\.?|extension|x|#)\s*(\d{1,6})\s*$/i;

/** The number in pieces: its digits, whether it says its country, and an extension. */
function take(raw: string): { digits: string; world: boolean; extension: string } {
  let main = raw.trim();
  let extension = "";
  const found = extensionAt.exec(main);
  if (found && /\d/.test(main.slice(0, found.index))) {
    extension = found[1];
    main = main.slice(0, found.index);
  }
  // "+44 (0) 20 7946 0958": the zero in brackets is only dialled inside the country.
  main = main.replace(/\(\s*0\s*\)/g, "");
  return { digits: main.replace(/\D/g, ""), world: /^[^\d]*\+/.test(main), extension };
}

const withExtension = (number: string, extension: string, { dropExtension }: PhoneOptions): string => (extension && !dropExtension ? `${number} ext ${extension}` : number);

function toWorld(raw: string, options: PhoneOptions): string | null {
  const { digits: written, world: plus, extension } = take(raw);
  let digits = written;
  let world = plus;
  if (!world && digits.startsWith("00") && digits.length >= 10) {
    world = true;
    digits = digits.slice(2);
  } else if (!world && options.home === "1" && digits.startsWith("011") && digits.length >= 11) {
    world = true;
    digits = digits.slice(3);
  }
  const code = world ? countryCode(digits) : options.home;
  if (!code) return null;
  let rest = world ? digits.slice(code.length) : digits;
  if (!world && rest.startsWith(code) && !written.startsWith("0") && rest.length - code.length >= (code === "1" ? 10 : 9)) rest = rest.slice(code.length);
  if (code === "7" && rest.length === 11 && rest.startsWith("8")) rest = rest.slice(1);
  else if (code === "36" && !world && rest.startsWith("06")) rest = rest.slice(2);
  else if (rest.startsWith("0") && !keepsZero.has(code)) rest = rest.slice(1);
  // Every number in North America has ten digits.
  if (code === "1" ? rest.length !== 10 : rest.length < 5 || rest.length + code.length > 15) return null;
  return withExtension(`+${code}${rest}`, extension, options);
}

function toDigits(raw: string, options: PhoneOptions): string | null {
  const { digits: written, world: plus, extension } = take(raw);
  if (written.length > 17) return null;
  let digits = written;
  let world = plus;
  if (!world && digits.startsWith("00") && digits.length > 8 && (digits.length >= 12 || options.codes.some((code) => digits.startsWith(code, 2)))) {
    world = true;
    digits = digits.slice(2);
  }
  const code = options.codes.find((one) => digits.startsWith(one) && (world ? digits.length > one.length : options.bareLength > 0 && digits.length === one.length + options.bareLength));
  let number = code ? digits.slice(code.length) : world && options.keepPlus ? `+${digits}` : digits;
  if (code && options.addZero && !number.startsWith("0")) number = `0${number}`;
  return withExtension(number, extension, options);
}

/** Words that may stand in front of a number. Any other word means that this is more than a number. */
const label = /^\s*(?:tel|telephone|phone|mobile|mob|cell|fax|office|home|work|t|m|p|f)\b[.:]*\s*/i;

/** The number in its new shape, or null when it cannot be one and should stay as it is. */
export function cleanPhone(raw: string, options: PhoneOptions): string | null {
  // 4.42E+11 is what is left of a number after a spreadsheet took it for a very large amount.
  const words = raw.replace(label, "").replace(extensionAt, "");
  if (!/\d/.test(raw) || /\p{L}/u.test(words)) return null;
  return options.style === "world" ? toWorld(raw, options) : toDigits(raw, options);
}

const phoneLike = /^(?:tel\.?:?\s*)?[+(]?[\d\s().\-/\u00a0\u2010-\u2013]{6,}(?:\s*(?:ext\.?|x|#)\s*\d{1,6})?$/i;

/** Whether a text can be a phone number. Plain digits also pass, so ask a whole column rather than one cell. */
export function looksLikePhone(value: string): boolean {
  const text = value.trim();
  if (!phoneLike.test(text)) return false;
  const digits = text.replace(/\D/g, "").length;
  if (digits < 7 || digits > 17) return false;
  // Dates and amounts are made of the same signs.
  return !/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(text) && !/^\d+[.,]\d+$/.test(text);
}

/** True for a number that shows itself to be one: a plus, brackets, or groups with a leading zero. */
export const isMarkedPhone = (value: string): boolean => looksLikePhone(value) && /^\s*(?:tel|\+|\(|00?\d)|\d[\s().-]+\d+[\s().-]+\d/i.test(value);

/**
 * The country a column is at home in, judged by the numbers that say so. Empty when they do not say,
 * or when they come from all over the world: then nobody knows where (020) 7946 0123 belongs.
 */
export function homeOf(values: Iterable<[value: string, count: number]>): { home: string; named: boolean } {
  const votes = new Map<string, number>();
  let plain = 0;
  let zero = 0;
  for (const [value, count] of values) {
    const { digits, world } = take(value);
    const code = world ? countryCode(digits) : digits.startsWith("00") ? countryCode(digits.slice(2)) : "";
    if (code) votes.set(code, (votes.get(code) ?? 0) + count);
    else if (digits.startsWith("0")) zero += count;
    else if (digits) plain += count;
  }
  const [best] = [...votes].sort((a, b) => b[1] - a[1]);
  if (!best) return { home: "", named: false };
  const all = [...votes.values()].reduce((sum, count) => sum + count, 0);
  // At home, numbers in North America never start with a zero. Almost everywhere else they do.
  const fits = best[0] === "1" ? !zero : !plain || !votes.has("1");
  return { home: fits && (best[1] >= all * 0.6 || !(zero + plain)) ? best[0] : "", named: true };
}
