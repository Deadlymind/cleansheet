/** Opens CSV files and workbooks. Every cell comes out as text, the way the file shows it. */
import type { CellObject, WorkBook } from "xlsx";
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
  /** "" puts every line into one cell. */
  separator?: string;
  /** The line with the headings, counted from 1. 0 means that the file has none. */
  heading?: number;
};
export type Found = Required<Reading> & {
  /** The line from which on a quotation mark is never closed, or 0. */
  openQuote: number;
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

export const separators = [",", ";", "\t", "|", ""] as const;

export const endingOf = (name: string): string => /\.[^.\\/]+$/.exec(name)?.[0].toLowerCase() ?? "";
export const isText = (name: string): boolean => (textEndings as readonly string[]).includes(endingOf(name));
export const isBook = (name: string): boolean => (bookEndings as readonly string[]).includes(endingOf(name));

export type Source = { kind: "text"; name: string; bytes: Uint8Array } | { kind: "book"; name: string; book: WorkBook; sheets: string[] };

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
  const sheets = book.SheetNames.filter((sheet) => book.Sheets[sheet]?.["!ref"] && book.Sheets[sheet]["!data"]?.some((row) => row?.some((cell) => cell && cell.v !== undefined && !isBlank(String(cell.v)))));
  if (!sheets.length) throw new ReadError("noSheet");
  return { kind: "book", name, book, sheets };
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

async function readText({ name, bytes }: { name: string; bytes: Uint8Array }, reading: Reading, language: string): Promise<{ rows: string[][]; found: Omit<Found, "heading"> }> {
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
  if (separator === "") return { rows: text.split("\n").map((line) => [line]), found: { encoding, separator, openQuote: 0 } };
  const { default: Papa } = await import("papaparse");
  const delimitersToGuess = [",", ";", "\t", "|"];
  separator ??= endingOf(name) === ".tsv" ? "\t" : Papa.parse<string[]>(text, { preview: 50, skipEmptyLines: true, delimitersToGuess }).meta.delimiter;
  const { data, errors } = Papa.parse<string[]>(text, { delimiter: separator });
  if (data.length <= 1 && errors.some(({ type }) => type === "Quotes")) throw new ReadError("quotes");
  const open = errors.find(({ code }) => code === "MissingQuotes");
  // Cells before the mark may hold line ends themselves, so lines are counted and not rows.
  const line = open ? text.slice(0, open.index ?? 0).split("\n").length + (named ? 1 : 0) : 0;
  return { rows: data, found: { encoding, separator, openQuote: line } };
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

/** The text of a cell as people see it, except where the format only hides digits. */
export function textOf(cell: CellObject | undefined, format: (pattern: string, value: number) => string): string {
  if (!cell || cell.v === undefined || cell.v === null) return "";
  if (cell.t === "b") return cell.v ? "TRUE" : "FALSE";
  if (cell.t !== "n" || typeof cell.v !== "number") return cell.t === "s" ? String(cell.v) : (cell.w ?? String(cell.v)).trim();
  const pattern = typeof cell.z === "string" ? cell.z : "General";
  const exact = String(Number(cell.v.toPrecision(15)));
  if (pattern === "General") return exact;
  const look = lookOf(pattern);
  if (look && Math.abs(cell.v) < 1e15) {
    const whole = Number((look.percent ? cell.v * 100 : cell.v).toPrecision(15));
    const shown = whole.toFixed(look.places);
    // Digits that the format hides are kept: 0.125 as 0% shows 13%, and says 12.5%.
    const hides = Number(shown) !== whole;
    // 1,234.50 is the number 1234.50. The comma is only how the sheet shows it.
    if (look.bare) return hides ? exact : shown;
    const numbers = cell.w?.match(/\d[\d,]*(?:\.\d+)?/g);
    if (hides && cell.w && numbers?.length === 1 && Math.abs(whole) > 1e-6) return cell.w.replace(numbers[0], String(Math.abs(whole))).trim();
  }
  // Excel shows its usual date and time with two digits for the year and in American order.
  if (/^m\/d\/yy h:mm/.test(pattern)) return format("yyyy-mm-dd hh:mm", cell.v);
  // Other formats, such as 00000 for postcodes, are part of what the cell says.
  return (cell.w ?? exact).trim();
}

/** Which line holds the headings. Titles above the table are passed over. 0 when the file starts with its first record. */
export function findHeading(rows: readonly (readonly string[])[]): number {
  const filled = (row: readonly string[]) => row.reduce((sum, value) => sum + (isBlank(value) ? 0 : 1), 0);
  const lines: { line: number; row: readonly string[]; filled: number }[] = [];
  for (let line = 0; line < rows.length && lines.length < 30; line += 1) {
    const count = filled(rows[line]);
    if (count) lines.push({ line: line + 1, row: rows[line], filled: count });
  }
  if (!lines.length) return 0;
  // The usual width of the table, taken from its first lines.
  const widths = lines.map((line) => line.filled).sort((a, b) => a - b);
  const usual = widths[Math.floor(widths.length / 2)];
  let at = 0;
  if (usual >= 3) while (at < 10 && at < lines.length - 1 && lines[at].filled <= Math.max(1, Math.floor(usual / 3))) at += 1;
  const { line, row } = lines[at];
  // An address in the first line and one below it: that is a record, not a heading.
  const next = lines[at + 1]?.row;
  return next && row.some((value, column) => emailLike.test(value.trim()) && emailLike.test((next[column] ?? "").trim())) ? 0 : line;
}

/** A table from the lines of a file. Lines above the headings are left out. */
export function tableFrom(rows: readonly (readonly string[])[], wanted: number | undefined, nameOf: (place: number) => string): { table: Table; heading: number } {
  let first = 0;
  while (first < rows.length && rows[first].every(isBlank)) first += 1;
  if (first >= rows.length) throw new ReadError("empty");
  const heading = Math.min(wanted ?? findHeading(rows), rows.length);
  const names = heading ? rows[heading - 1] : [];
  const start = heading || first;
  let end = rows.length;
  // The line end at the end of a file is not a row. ",,," is one, even if it says nothing.
  while (end > start && rows[end - 1].length <= 1 && (rows[end - 1][0] ?? "") === "") end -= 1;
  let width = names.length;
  for (let row = start; row < end; row += 1) if (rows[row].length > width) width = rows[row].length;
  const emptyBelow = (column: number) => {
    for (let row = start; row < end; row += 1) if (!isBlank(rows[row][column] ?? "")) return false;
    return true;
  };
  // Many programs end each line with a separator too many.
  while (width > 1 && isBlank(names[width - 1] ?? "") && emptyBelow(width - 1)) width -= 1;
  const titles = uniqueNames(Array.from({ length: width }, (_, column) => trimSpaces(names[column] ?? "", { repeated: true, breaks: true, invisible: true }) || nameOf(column + 1)));
  const columns: Column[] = titles.map((name, column) => ({ id: `c${column}`, name }));
  const cells = columns.map((_, column) => {
    const values = new Array<string>(end - start);
    for (let row = start; row < end; row += 1) values[row - start] = rows[row][column] ?? "";
    return values;
  });
  return { table: { columns, cells, rows: Array.from({ length: end - start }, (_, row) => row) }, heading };
}

export type Opened = { table: Table; found: Found; /** The first lines as they stand in the file, for choosing the headings. */ lines: string[][] };

/** Reads one table: the text file, or one worksheet of the workbook. */
export async function readTable(source: Source, sheet: string, reading: Reading, nameOf: (place: number) => string, language = "en"): Promise<Opened> {
  let rows: string[][];
  let found: Omit<Found, "heading"> = { encoding: "", separator: "", openQuote: 0 };
  if (source.kind === "text") ({ rows, found } = await readText(source, reading, language));
  else {
    const { SSF } = await import("xlsx");
    // Workbooks from old Macs count their days from 1904.
    const from = { date1904: Boolean(source.book.Workbook?.WBProps?.date1904) };
    const format = (pattern: string, value: number): string => String(SSF.format(pattern, value, from));
    const data = source.book.Sheets[sheet]?.["!data"];
    if (!data) throw new ReadError("noSheet", sheet);
    // Rows and cells that were never used are holes in the list.
    rows = Array.from(data, (row) => Array.from(row ?? [], (cell) => textOf(cell, format)));
    const left = rows.reduce((least, row) => {
      const at = row.findIndex((value) => value !== "");
      return at < 0 ? least : Math.min(least, at);
    }, Number.POSITIVE_INFINITY);
    if (left > 0 && Number.isFinite(left)) rows = rows.map((row) => row.slice(left));
  }
  const { table, heading } = tableFrom(rows, reading.heading, nameOf);
  return { table, found: { ...found, heading }, lines: rows.slice(0, 12).map((row) => row.slice(0, 12)) };
}
