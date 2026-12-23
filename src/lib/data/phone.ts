export interface PhoneOptions {
  /** Country calling codes to remove, without "+" (e.g. ["1", "44"]). */
  prefixes: string[];
  /**
   * Also remove a code written without "+" or "00" when the number is exactly
   * `code + nationalLength` digits long (e.g. 15551234567 → 5551234567).
   */
  stripBare: boolean;
  /** Expected length of the national number, used by `stripBare`. */
  nationalLength: number;
  /** Prepend a trunk "0" after a code is removed (+44 7911… → 07911…). */
  addTrunkZero: boolean;
  /** Keep a leading "+" on international numbers whose code was not removed. */
  keepPlus: boolean;
  /** Drop extensions such as "ext. 204" or "x204". Otherwise they are kept as " ext 204". */
  dropExtension: boolean;
}

export const DEFAULT_PHONE_OPTIONS: PhoneOptions = {
  prefixes: [],
  stripBare: false,
  nationalLength: 10,
  addTrunkZero: false,
  keepPlus: true,
  dropExtension: true,
};

/** Parses "1, +44; 0091" into ["44", "1", "91"] (longest first). */
export function parsePrefixList(input: string): string[] {
  const codes = input
    .split(/[\s,;]+/)
    .map((p) => p.replace(/^(\+|00)/, "").replace(/\D/g, ""))
    .filter((p) => p.length > 0 && p.length <= 4);
  return Array.from(new Set(codes)).sort((a, b) => b.length - a.length);
}

const EXTENSION_RE = /\s*(?:ext\.?|extension|x|#)\s*(\d{1,6})\s*$/i;

/** "555-0101 / 555-0102": read in one go, two numbers make a third one. In "030 / 1234567" only the area code is held apart. */
const isSeveral = (text: string): boolean => text.split(/[\r\n/;,|]+/).filter((part) => part.replace(/\D/g, "").length >= 7).length > 1;

/**
 * Normalises a phone number to digits only, optionally removing country
 * codes. Values without any digits or with two numbers are returned unchanged. Leading zeros are
 * always preserved because the value never passes through a number type.
 */
export function cleanPhoneValue(raw: string, options: PhoneOptions): string {
  const value = raw.trim();
  if (value === "") return "";

  let main = value;
  let extension = "";
  const extMatch = main.match(EXTENSION_RE);
  if (extMatch && /\d/.test(main.slice(0, extMatch.index))) {
    extension = extMatch[1];
    main = main.slice(0, extMatch.index);
  }

  // "+44 (0) 20 7946 0958": the "(0)" is an optional trunk prefix.
  main = main.replace(/\(\s*0\s*\)/g, "");

  let digits = main.replace(/\D/g, "");
  if (digits === "" || isSeveral(main)) return raw;

  let international = /^\s*\+/.test(main);
  if (!international && digits.startsWith("00") && digits.length > 8) {
    const rest = digits.slice(2);
    if (options.prefixes.some((p) => rest.startsWith(p)) || digits.length >= 12) {
      international = true;
      digits = rest;
    }
  }

  let result: string;
  let removed = false;
  if (international) {
    const code = options.prefixes.find((p) => digits.startsWith(p) && digits.length > p.length);
    if (code) {
      result = digits.slice(code.length);
      removed = true;
    } else {
      result = options.keepPlus ? `+${digits}` : digits;
    }
  } else {
    const code = options.stripBare
      ? options.prefixes.find(
          (p) => digits.startsWith(p) && digits.length === p.length + options.nationalLength,
        )
      : undefined;
    if (code) {
      result = digits.slice(code.length);
      removed = true;
    } else {
      result = digits;
    }
  }

  if (removed && options.addTrunkZero && !result.startsWith("0")) result = `0${result}`;
  if (extension && !options.dropExtension) result = `${result} ext ${extension}`;
  return result;
}
