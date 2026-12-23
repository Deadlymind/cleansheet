/** Opens CSV files and workbooks. Every cell comes out as text, the way the file shows it. */
import type { CellObject, WorkBook } from "xlsx";
import { readDate } from "./dates";
import { isFiller } from "./fillers";
import { readNumber } from "./numbers";
import { isMarkedPhone, looksLikePhone } from "./phones";
import { emailLike } from "./profile";
import { trimSpaces } from "./spaces";
import { type Column, isBlank, type Table, uniqueNames } from "./table";

export const largestFile = 100 * 1024 * 1024;
export const textEndings = [".csv", ".tsv", ".txt"] as const;
export const bookEndings = [".xlsx", ".xlsm", ".xls", ".ods"] as const;
/** For file pickers. */
export const acceptedFiles = [...textEndings, ...bookEndings, "text/csv", "text/tab-separated-values", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "application/vnd.oasis.opendocument.spreadsheet"].join(",");

export type ReadProblem = "type" | "size" | "empty" | "binary" | "quotes" | "password" | "damaged" | "notBook" | "noSheet";
/** Why a file could not be opened. The page turns it into a sentence in the visitor's language. */
export class ReadError extends Error {
  constructor(
    readonly problem: ReadProblem,
    readonly detail = "",
  ) {
    super(problem);
    this.name = "ReadError";
  }
}

/** How to read a file. Whatever is left out is found out by looking at the file. */
export type Reading = {
  /** A name TextDecoder knows. */
  encoding?: string;
  /** "" puts every line into one cell, "fixed" cuts all lines at the same places. */
  separator?: string;
  /** For "fixed": at which character each column begins, counted from 0. */
  cuts?: readonly number[];
  /** The line with the headings, counted from 1. 0 means that the file has none. */
  heading?: number;
  /** Read the file as the first version of this app did. Steps from that time count its rows and compare its texts. */
  old?: boolean;
};
/** How a file was read, and what people should know about it. */
export type Found = Required<Omit<Reading, "old">> & {
  /** The line from which on a quotation mark is never closed, or 0. */
  openQuote: number;
  /** The first line could be a record as well. */
  unsure: boolean;
  /** Lines above the headings that hold something. They are left out. */
  above: number;
  /** Headings that got a number because another column has the same. */
  doubled: number;
  /** Columns with cells but without a heading. */
  unnamed: number;
  /** Rows with more cells than there are columns, and the line of the first one. */
  astray: { rows: number; line: number };
  /** Formulas without a result: the program that wrote the workbook never worked them out. */
  formulas: number;
};

/** Text encodings to choose from, with the languages whose computers use them. */
export const encodings: readonly { id: string; languages: readonly string[] }[] = [
  { id: "utf-8", languages: [] },
  { id: "utf-16le", languages: [] },
  { id: "utf-16be", languages: [] },
  { id: "windows-1252", languages: ["en", "de", "fr", "es", "it", "pt", "nl", "id"] },
  { id: "windows-1250", languages: ["pl"] },
  { id: "windows-1251", languages: ["ru", "uk"] },
  { id: "windows-1253", languages: ["el"] },
  { id: "windows-1254", languages: ["tr"] },
  { id: "windows-1255", languages: ["he"] },
  { id: "windows-1256", languages: ["ar", "ur", "fa"] },
  { id: "windows-1257", languages: ["lt", "lv", "et"] },
  { id: "windows-1258", languages: ["vi"] },
  { id: "windows-874", languages: ["th"] },
  { id: "shift_jis", languages: ["ja"] },
  { id: "gb18030", languages: ["zh"] },
  { id: "big5", languages: [] },
  { id: "euc-kr", languages: ["ko"] },
  { id: "macintosh", languages: [] },
];

export const separators = [",", ";", "\t", "|", "", "fixed"] as const;

export const endingOf = (name: string): string => /\.[^.\\/]+$/.exec(name)?.[0].toLowerCase() ?? "";
export const isText = (name: string): boolean => (textEndings as readonly string[]).includes(endingOf(name));
export const isBook = (name: string): boolean => (bookEndings as readonly string[]).includes(endingOf(name));

/** `hidden` names the worksheets that Excel does not show. */
export type Source = { kind: "text"; name: string; bytes: Uint8Array } | { kind: "book"; name: string; book: WorkBook; sheets: string[]; hidden: string[] };

/** The first look at a file: is it one we can read, and which worksheets does it have? */
export async function openSource(name: string, bytes: Uint8Array): Promise<Source> {
  if (!isText(name) && !isBook(name)) throw new ReadError("type", name);
  if (!bytes.length) throw new ReadError("empty");
  if (bytes.length > largestFile) throw new ReadError("size", String(bytes.length));
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b && [3, 5, 7].includes(bytes[2]);
  const old = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  // A workbook that was given the wrong ending is still a workbook.
  if (isText(name) && !zip && !old) return { kind: "text", name, bytes };
  const markup = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart().startsWith("<");
  if (!zip && !old && !(markup && endingOf(name) === ".xls")) throw new ReadError("notBook", endingOf(name));
  const XLSX = await import("xlsx");
  let book: WorkBook;
  try {
    book = XLSX.read(bytes, { type: "array", dense: true, cellNF: true, cellText: true, dateNF: "yyyy-mm-dd" });
  } catch (error) {
    throw new ReadError(/password|encrypt/i.test(String(error)) ? "password" : "damaged");
  }
  const sheets = book.SheetNames.filter((sheet) => book.Sheets[sheet]?.["!ref"] && book.Sheets[sheet]["!data"]?.some((row) => row?.some((cell) => cell && (cell.f || (cell.v !== undefined && !isBlank(String(cell.v)))))));
  if (!sheets.length) throw new ReadError("noSheet");
  const hidden = sheets.filter((sheet) => book.Workbook?.Sheets?.[book.SheetNames.indexOf(sheet)]?.Hidden);
  // What people see in Excel comes first.
  return { kind: "book", name, book, sheets: [...sheets.filter((sheet) => !hidden.includes(sheet)), ...hidden], hidden };
}

/** Finds out how a text was saved: by its first bytes, by the zeros of UTF-16, or by whether it is valid UTF-8. */
export function findEncoding(bytes: Uint8Array, language = "en"): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  const sample = bytes.subarray(0, 8000);
  const zeros = [0, 0];
  for (let index = 0; index < sample.length; index += 1) if (!sample[index]) zeros[index % 2] += 1;
  if (zeros[0] + zeros[1] > 8) {
    const [most, least] = zeros[1] > zeros[0] ? [zeros[1], zeros[0]] : zeros;
    if (most < sample.length * 0.3 || least > most * 0.1) throw new ReadError("binary");
    return zeros[1] > zeros[0] ? "utf-16le" : "utf-16be";
  }
  if (isValid(bytes, "utf-8")) return "utf-8";
  // Saved by an older program on a computer that most likely speaks the visitor's language.
  const local = encodings.find(({ languages }) => languages.includes(language))?.id ?? "windows-1252";
  return isValid(bytes, local) ? local : "windows-1252";
}
function isValid(bytes: Uint8Array, encoding: string): boolean {
  try {
    new TextDecoder(encoding, { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/**
 * Where the columns of a text with fixed widths begin: behind every gap of two spaces or more that goes through all lines.
 * One space is enough where a long text fills its column, as long as most lines leave more room and begin again there.
 */
export function findCuts(lines: readonly string[]): number[] {
  const some = lines.filter((line) => line.trim()).slice(0, 200);
  // A title above the table fills the gaps, so the search may start a little further down.
  for (let from = 0; from <= 5 && some.length - from >= 3; from += 1) {
    const rows = some.slice(from);
    const filled: boolean[] = [];
    for (const line of rows) for (let place = 0; place < line.length; place += 1) if (line[place] !== " ") filled[place] = true;
    const most = (test: (line: string) => boolean) => rows.filter(test).length * 2 > rows.length;
    const begins = (place: number) => !filled[place - 2] || (most((line) => (line[place] ?? " ") !== " ") && most((line) => !line.slice(place - 2, place).trim()));
    const cuts = [0];
    for (let place = 2; place < filled.length; place += 1) if (filled[place] && !filled[place - 1] && filled.indexOf(true) < place && begins(place)) cuts.push(place);
    if (cuts.length > 1) return cuts;
  }
  return [0];
}
/** Whether every line has this sign, and all of them equally often. */
function isEven(lines: readonly string[], sign: string): boolean {
  const counts = new Set(lines.filter((line) => line.trim()).slice(0, 50).map((line) => line.split(sign).length));
  return counts.size === 1 && !counts.has(1);
}

type Lines = { rows: string[][]; found: Pick<Found, "encoding" | "separator" | "cuts" | "openQuote">; /** The line of a row in the file, counted from 1. */ lineOf: (row: number) => number; /** Rows where a word goes over a cut. */ crossed?: number[] };
async function readText({ name, bytes }: { name: string; bytes: Uint8Array }, reading: Reading, language: string): Promise<Lines> {
  const encoding = reading.encoding ?? findEncoding(bytes, language);
  // One kind of line end for the whole file: a file that mixes them would have its rows run together.
  let text = new TextDecoder(encoding).decode(bytes).replace(/^\ufeff/, "");
  if (text.includes("\r")) text = text.replace(/\r\n?/g, "\n");
  let separator = reading.separator;
  // Excel's first line "sep=;" names the separator. It is not part of the table.
  const named = /^sep=(.)\n/i.exec(text);
  if (named) {
    text = text.slice(named[0].length);
    separator ??= named[1];
  }
  if (isBlank(text)) throw new ReadError("empty");
  const above = named ? 1 : 0;
  const lineOf = (row: number) => row + 1 + above;
  if (separator === "") return { rows: text.split("\n").map((line) => [line]), found: { encoding, separator, cuts: [], openQuote: 0 }, lineOf };
  if (separator === "fixed" || (separator === undefined && !reading.old && endingOf(name) !== ".tsv" && !text.includes("\t"))) {
    const lines = text.split("\n");
    const cuts = separator && reading.cuts?.length ? [...reading.cuts] : findCuts(lines);
    if (separator || (cuts.length > 1 && ![",", ";", "|"].some((sign) => isEven(lines, sign)))) {
      const crossed = lines.flatMap((line, row) => (cuts.some((at) => at > 0 && /^\S\S$/.test(line.slice(at - 1, at + 1))) ? [row] : []));
      return { rows: lines.map((line) => (line.trim() ? cuts.map((at, index) => line.slice(at, cuts[index + 1]).trim()) : [""])), found: { encoding, separator: "fixed", cuts, openQuote: 0 }, lineOf, crossed };
    }
  }
  const { default: Papa } = await import("papaparse");
  const delimitersToGuess = [",", ";", "\t", "|"];
  separator ??= endingOf(name) === ".tsv" ? "\t" : Papa.parse<string[]>(text, { preview: 50, skipEmptyLines: true, delimitersToGuess }).meta.delimiter;
  const { data, errors } = Papa.parse<string[]>(text, { delimiter: separator });
  if (data.length <= 1 && errors.some(({ type }) => type === "Quotes")) throw new ReadError("quotes");
  const open = errors.find(({ code }) => code === "MissingQuotes");
  // Cells before the mark may hold line ends themselves, so lines are counted and not rows.
  const line = open ? text.slice(0, open.index ?? 0).split("\n").length + above : 0;
  return {
    rows: data,
    found: { encoding, separator, cuts: [], openQuote: line },
    lineOf: (row) => data.slice(0, row).reduce((sum, cells) => sum + cells.reduce((breaks, cell) => breaks + cell.split("\n").length - 1, 0), lineOf(row)),
  };
}

/** What a number format shows: one plain number, or one with signs around it such as $ and %. Null for days, codes and all the rest. */
type NumberLook = { bare: boolean; percent: boolean; places: number };
const looks = new Map<string, NumberLook | null>();
function lookOf(pattern: string): NumberLook | null {
  let look = looks.get(pattern);
  if (look === undefined) {
    // The part for positive numbers, without the room that is left for brackets and signs.
    const positive = pattern.split(";")[0].replace(/[_*]./g, "");
    // Texts in quotes, colours and signs of currency say nothing about the digits.
    const digits = positive.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "");
    const one = /^[^0#?.,a-z]*(?:#,##)?0(?:\.(0+))?[^0#?.,a-z]*$/i.exec(digits);
    look = one && { bare: /^(?:\[[a-z]+\])?(?:#,##)?0(?:\.0+)?$/i.test(positive), percent: digits.includes("%"), places: one[1]?.length ?? 0 };
    looks.set(pattern, look);
  }
  return look;
}

type Format = (pattern: string, value: number) => string;
/** The part of a pattern that is for positive numbers, without texts, colours and the room that is left for brackets. */
const bareOf = (pattern: string): string => pattern.replace(/"[^"]*"|\\.|\[(?!h+\]|m+\]|s+\])[^\]]*\]|[_*]./gi, "").split(";")[0];

/**
 * A day as 2026-03-04, since 03/04/2026 can be read in two ways and 4-Mar has lost its year. Null when the sheet shows
 * it in a way that leaves no question, or when it is no day.
 */
function dayText(pattern: string, value: number, format: Format): string | null {
  const bare = bareOf(pattern);
  if (/[0#?]/.test(bare.replace(/s\.0+/gi, "")) || !/[ymdhs]/i.test(bare)) return null;
  const clock = /h|s/i.test(bare);
  const day = /(?<!d)d{1,2}(?!d)/i.test(bare);
  const date = day || /y|m{3}/i.test(bare);
  const seconds = Math.round((value % 1) * 86_400);
  const time = `hh:mm${/s/i.test(bare) || seconds % 60 ? ":ss" : ""}`;
  if (/\[/.test(bare)) return null;
  // At a plain dot between the parts the library gives up and leaves the bare number.
  const written = !/\.(?!0)/.test(bare);
  if (value < 1) return written ? null : format(time, value);
  // "Mar 2026" stands for the first of the month, and "4 March 2026 14:05" says everything.
  if (written && date && !day && Number(format("d", value)) === 1 && !seconds) return null;
  if (written && day && /m{3}/i.test(bare) && /y{3}/i.test(bare) && (clock || !seconds)) return null;
  return format(seconds || (clock && date) ? `yyyy-mm-dd ${time}` : "yyyy-mm-dd", value);
}

/** The text of a cell as people see it, except where the format hides something or can be read in two ways. */
export function textOf(cell: CellObject | undefined, format: Format, old = false): string {
  if (!cell) return "";
  // Without a result the formula is all there is. An empty cell would hide that something belongs there.
  if (cell.v === undefined || cell.v === null) return cell.f && !old ? `=${cell.f}` : "";
  if (cell.t === "b") return cell.v ? "TRUE" : "FALSE";
  if (cell.t !== "n" || typeof cell.v !== "number") return cell.t === "s" ? String(cell.v) : (cell.w ?? String(cell.v)).trim();
  const pattern = typeof cell.z === "string" ? cell.z : "General";
  const exact = String(Number(cell.v.toPrecision(15)));
  if (pattern === "General") return exact;
  if (!old) {
    const day = dayText(pattern, cell.v, format);
    if (day) return day;
    // 1,235 for 1234567, 1.23E+06 and 1 1/2 are ways to show a number, not to write it down.
    if (/[0#?],+(?![0#?,])|e[+-]|[0#?]\s*\/\s*[0#?]/i.test(bareOf(pattern))) return exact;
  }
  const look = lookOf(pattern);
  if (look && Math.abs(cell.v) < 1e15) {
    const whole = Number((look.percent ? cell.v * 100 : cell.v).toPrecision(15));
    const shown = whole.toFixed(look.places);
    // Digits that the format hides are kept: 0.125 as 0% shows 13%, and says 12.5%.
    const hides = Number(shown) !== whole;
    // 1,234.50 is the number 1234.50. The comma is only how the sheet shows it.
    if (look.bare) return hides ? exact : shown;
    const numbers = cell.w?.match(/\d[\d,]*(?:\.\d+)?/g);
    if (cell.w && numbers?.length === 1 && Math.abs(whole) > 1e-6) {
      if (hides) return cell.w.replace(numbers[0], String(Math.abs(whole))).trim();
      if (!old) return cell.w.replace(numbers[0], Math.abs(whole).toFixed(look.places)).trim();
    }
  }
  // Excel shows its usual date and time with two digits for the year and in American order.
  if (/^m\/d\/yy h:mm/.test(pattern)) return format("yyyy-mm-dd hh:mm", cell.v);
  // Other formats, such as 00000 for postcodes, are part of what the cell says.
  return (cell.w ?? exact).trim();
}

type Kind = "email" | "date" | "phone" | "number" | "text";
function kindOf(value: string): Kind {
  const text = value.trim();
  if (emailLike.test(text)) return "email";
  if (readDate(text)) return "date";
  if (isMarkedPhone(text)) return "phone";
  return readNumber(text) ? "number" : "text";
}
const year = /^(?:19|20)\d\d$/;
/**
 * How much the first line looks like a record: its cells are of the same kind as those below, or say the same as one of
 * them. Years and rows of growing numbers also make good headings, so they count for little.
 */
function recordIn(first: readonly string[], below: readonly (readonly string[])[]): "record" | "heading" | "unsure" {
  let record = 0;
  let heading = 0;
  let numbers = 0;
  let repeated = 0;
  let last = Number.NEGATIVE_INFINITY;
  let growing = true;
  const words = first.filter((value) => !isBlank(value)).length;
  first.forEach((value, column) => {
    if (isBlank(value) || isFiller(value)) return;
    const others = below.map((row) => row[column] ?? "").filter((other) => !isBlank(other) && !isFiller(other));
    if (!others.length) return;
    const kind = kindOf(value);
    const same = others.filter((other) => kindOf(other) === kind || (kind === "phone" && looksLikePhone(other))).length / others.length;
    if (kind === "text") {
      const typed = others.filter((other) => kindOf(other) !== "text").length / others.length;
      if (typed >= 0.7) heading += 2;
      else if (others.some((other) => other.trim() === value.trim())) repeated += 1;
    } else if (same >= 0.7) {
      if (kind !== "number") record += kind === "email" ? 3 : 2;
      else if (!year.test(value.trim()) || others.filter((other) => year.test(other.trim())).length > others.length / 2) {
        const number = Number.parseFloat(value.replace(/[^\d.-]/g, ""));
        growing &&= number > last;
        last = number;
        numbers += 1;
      }
    }
  });
  // The same headings again further down come from files that were put together.
  if (repeated === words && below.some((row) => first.every((value, column) => (row[column] ?? "") === value))) return "heading";
  if (numbers && !(growing && numbers > 1)) record += 2;
  record += repeated > 1 ? 2 : 0;
  if (record > heading) return "record";
  return record || numbers || repeated ? "unsure" : "heading";
}

/** Which line holds the headings. Titles above the table are passed over. `line` is 0 when the file starts with its first record. */
export function findHeading(rows: readonly (readonly string[])[], old = false): { line: number; unsure: boolean } {
  const filled = (row: readonly string[]) => row.reduce((sum, value) => sum + (isBlank(value) ? 0 : 1), 0);
  const lines: { line: number; row: readonly string[]; filled: number }[] = [];
  for (let line = 0; line < rows.length && lines.length < 30; line += 1) {
    const count = filled(rows[line]);
    if (count) lines.push({ line: line + 1, row: rows[line], filled: count });
  }
  if (!lines.length) return { line: 0, unsure: false };
  // The usual width of the table, taken from its first lines.
  const widths = lines.map((line) => line.filled).sort((a, b) => a - b);
  const usual = widths[Math.floor(widths.length / 2)];
  let at = 0;
  if (usual >= 3) while (at < 10 && at < lines.length - 1 && lines[at].filled <= Math.max(1, Math.floor(usual / 3))) at += 1;
  const { line, row } = lines[at];
  if (old) {
    const next = lines[at + 1]?.row;
    const mails = next && row.some((value, column) => emailLike.test(value.trim()) && emailLike.test((next[column] ?? "").trim()));
    return { line: mails ? 0 : line, unsure: false };
  }
  const looks = recordIn(row, lines.slice(at + 1).map((one) => one.row));
  // Below a title the table may start with a record as well. Then only the titles are no part of it, and somebody has to say so.
  return looks === "record" ? { line: at ? line : 0, unsure: at > 0 } : { line, unsure: looks === "unsure" };
}

/** A table from the lines of a file. Lines above the headings are left out. */
export function tableFrom(rows: readonly (readonly string[])[], wanted: number | undefined, nameOf: (place: number) => string, old = false): { table: Table; found: Omit<Found, "encoding" | "separator" | "cuts" | "openQuote" | "formulas"> } {
  let first = 0;
  while (first < rows.length && rows[first].every(isBlank)) first += 1;
  if (first >= rows.length) throw new ReadError("empty");
  const guess = wanted === undefined ? findHeading(rows, old) : { line: wanted, unsure: false };
  const heading = Math.min(guess.line, rows.length);
  const names = heading ? rows[heading - 1] : [];
  const start = heading || first;
  let end = rows.length;
  // The line end at the end of a file is not a row. ",,," is one, even if it says nothing.
  while (end > start && rows[end - 1].length <= 1 && (rows[end - 1][0] ?? "") === "") end -= 1;
  let width = names.length;
  for (let row = start; row < end; row += 1) if (rows[row].length > width) width = rows[row].length;
  /** How many cells below a heading hold something. */
  const filledIn = Array.from({ length: width }, (_, column) => {
    let count = 0;
    if (heading && !isBlank(names[column] ?? "")) return count;
    for (let row = start; row < end; row += 1) if (!isBlank(rows[row][column] ?? "")) count += 1;
    return count;
  });
  // Many programs end each line with a separator too many.
  while (width > 1 && isBlank(names[width - 1] ?? "") && !filledIn[width - 1]) width -= 1;
  const written = Array.from({ length: width }, (_, column) => trimSpaces(names[column] ?? "", { repeated: true, breaks: true, invisible: true }));
  const titles = uniqueNames(written.map((name, column) => name || nameOf(column + 1)));
  const columns: Column[] = titles.map((name, column) => ({ id: `c${column}`, name }));
  // Cells to the right of the last heading: a column that nobody has named, or a few rows with a separator too many.
  let named = written.length;
  while (named && !written[named - 1]) named -= 1;
  const extra = (column: number) => column >= named && filledIn[column] < (end - start) / 2;
  const astray = { rows: 0, line: 0 };
  if (heading && width > named && extra(named)) {
    for (let row = start; row < end; row += 1) {
      if (!rows[row].some((value, column) => column >= named && !isBlank(value))) continue;
      astray.rows += 1;
      astray.line ||= row + 1;
    }
  }
  const above = rows.slice(0, Math.max(0, heading - 1)).filter((row) => !row.every(isBlank)).length;
  const doubled = written.filter((name, column) => name && titles[column] !== name).length;
  const unnamed = heading ? written.filter((name, column) => !name && filledIn[column] && !extra(column)).length : 0;
  const cells = columns.map((_, column) => {
    const values = new Array<string>(end - start);
    for (let row = start; row < end; row += 1) values[row - start] = rows[row][column] ?? "";
    return values;
  });
  return { table: { columns, cells, rows: Array.from({ length: end - start }, (_, row) => row) }, found: { heading, unsure: guess.unsure, above, doubled, unnamed, astray } };
}

export type Opened = { table: Table; found: Found; /** The first lines as they stand in the file, for choosing the headings. */ lines: string[][] };

/** Reads one table: the text file, or one worksheet of the workbook. */
export async function readTable(source: Source, sheet: string, reading: Reading, nameOf: (place: number) => string, language = "en"): Promise<Opened> {
  let rows: string[][];
  let formulas = 0;
  let text: Omit<Lines, "rows"> = { found: { encoding: "", separator: "", cuts: [], openQuote: 0 }, lineOf: (row) => row + 1 };
  if (source.kind === "text") ({ rows, ...text } = await readText(source, reading, language));
  else {
    const { SSF } = await import("xlsx");
    // Workbooks from old Macs count their days from 1904.
    const from = { date1904: Boolean(source.book.Workbook?.WBProps?.date1904) };
    const format = (pattern: string, value: number): string => String(SSF.format(pattern, value, from));
    const data = source.book.Sheets[sheet]?.["!data"];
    if (!data) throw new ReadError("noSheet", sheet);
    // Rows and cells that were never used are holes in the list.
    rows = Array.from(data, (row) =>
      Array.from(row ?? [], (cell) => {
        if (cell?.f && (cell.v === undefined || cell.v === null)) formulas += 1;
        return textOf(cell, format, reading.old);
      }),
    );
    const left = rows.reduce((least, row) => {
      const at = row.findIndex((value) => value !== "");
      return at < 0 ? least : Math.min(least, at);
    }, Number.POSITIVE_INFINITY);
    if (left > 0 && Number.isFinite(left)) rows = rows.map((row) => row.slice(left));
  }
  const { table, found } = tableFrom(rows, reading.heading, nameOf, reading.old);
  const crossed = text.crossed?.filter((row) => row >= found.heading) ?? [];
  const astray = crossed.length ? { rows: crossed.length, line: text.lineOf(crossed[0]) } : { rows: found.astray.rows, line: found.astray.rows ? text.lineOf(found.astray.line - 1) : 0 };
  return { table, found: { ...text.found, ...found, astray, formulas }, lines: rows.slice(0, 12).map((row) => row.slice(0, 12)) };
}
