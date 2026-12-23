/** Writes the clean table as CSV, as a workbook, as JSON or for the clipboard. */
import type { CellObject, WorkSheet } from "xlsx";
import { dayNumber, readDate } from "./dates";
import { type Cells, isBlank, type Table } from "./table";

export type FileKind = "csv" | "xlsx" | "json";
export type ExportOptions = {
  kind: FileKind;
  separator: "," | ";" | "\t" | "|";
  /** Three bytes at the start that tell Excel the file is UTF-8. */
  mark: boolean;
  /** Write plain numbers as numbers, and days in a workbook as days. Codes, phone numbers and postcodes stay text. */
  numbers: boolean;
};
export const exportDefaults: ExportOptions = { kind: "csv", separator: ",", mark: true, numbers: true };

export const endingFor = ({ kind, separator }: Pick<ExportOptions, "kind" | "separator">): string => (kind === "csv" && separator === "\t" ? "tsv" : kind);
export const typeFor = (kind: FileKind): string => ({ csv: "text/csv;charset=utf-8", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", json: "application/json" })[kind];

/** Rows are written in portions: one text of hundreds of megabytes would be too long for the browser. */
const portion = 20_000;

/** Quotes keep a text one cell that would fall apart without them. */
const quoting = (separator: string): ((value: string) => string) => {
  const special = new RegExp(`["\\r\\n${separator === "|" ? "\\|" : separator}]|^\\s|\\s$`);
  return (value) => (special.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
};

export function toText(table: Table, separator: string, mark: boolean, lineEnd = "\r\n"): string[] {
  const quote = quoting(separator);
  const alone = table.columns.length === 1;
  const parts = [(mark ? "\ufeff" : "") + table.columns.map(({ name }) => quote(name)).join(separator)];
  for (let start = 0; start < table.rows.length; start += portion) {
    const lines: string[] = [];
    for (let row = start; row < Math.min(start + portion, table.rows.length); row += 1) {
      const line = table.cells.map((column) => quote(column[row])).join(separator);
      // An empty line would be skipped by the next program, so an empty single cell gets its quotes.
      lines.push(alone && line === "" ? '""' : line);
    }
    parts.push(lineEnd + lines.join(lineEnd));
  }
  return parts;
}

/** Rows of texts the way spreadsheets copy them. A cell with a tab or a line end gets quotes, so that it stays one cell. */
export const clip = (rows: readonly (readonly string[])[]): string => rows.map((row) => row.map((value) => (/[\t\r\n]|^"/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)).join("\t")).join("\n");
export const toClipboard = (table: Table): string => clip([table.columns.map(({ name }) => name), ...table.rows.map((_, row) => table.cells.map((column) => column[row]))]);

/** Reads what a spreadsheet, a web page or this app has put on the clipboard. */
export function fromClipboard(text: string): string[][] {
  const rows: string[][] = [[]];
  // A cell in quotes may hold tabs and line ends. Quotes that never close belong to the text.
  const cell = /"((?:[^"]|"")*)"(?=\t|\r?\n|$)|[^\t\r\n]*/y;
  let at = 0;
  while (at <= text.length) {
    cell.lastIndex = at;
    const found = cell.exec(text);
    if (!found) break;
    rows[rows.length - 1].push(found[1] === undefined ? found[0] : found[1].replace(/""/g, '"'));
    at += found[0].length;
    if (text[at] === "\t") at += 1;
    else {
      const end = /\r\n|[\r\n]/y;
      end.lastIndex = at;
      const line = end.exec(text);
      if (!line) break;
      at += line[0].length;
      // The line end after the last row starts no new one.
      if (at === text.length) break;
      rows.push([]);
    }
  }
  return rows;
}

/** Copied cells as a file of their own. Null when they are no table: that takes headings and at least one row. */
export function fileFromClipboard(text: string, name: string): File | null {
  const rows = fromClipboard(text);
  if (rows.filter((row) => row.some((cell) => cell.trim())).length < 2) return null;
  // Lines without tabs may be written like a CSV file. How exactly is found out when the file is read.
  const content = text.includes("\t") ? rows.map((row) => row.map(quoting(",")).join(",")).join("\r\n") : text;
  return new File([content], `${name}.csv`, { type: "text/csv" });
}

const plainNumber = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,10})?$/;
const isCode = /^(?:0\d+|\+\d+|\d{12,})$/;
/** Whether the numbers of a column may be written as numbers. One 00042 or +44… and the whole column stays text. */
export const holdsNumbers = (cells: Cells): boolean => !cells.some((value) => isCode.test(value));
export const isPlainNumber = (value: string): boolean => plainNumber.test(value) && value.replace(/\D/g, "").length <= 15;

/** Excel counts its days from the end of 1899, and only those from March 1900 on are right. */
const firstDay = Date.UTC(1899, 11, 30) / 86_400_000;
/** The day as Excel counts it, for texts like 2026-12-31, or null. */
export function excelDay(value: string): number | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return null;
  const read = readDate(value);
  const day = read?.sure ? dayNumber(read) - firstDay : 0;
  return day > 60 ? day : null;
}
/** Whether every cell of a column is a day written like 2026-12-31. One that is not, and the whole column stays text. */
export const holdsDays = (cells: Cells): boolean => cells.some((value) => !isBlank(value)) && cells.every((value) => value === "" || excelDay(value) !== null);

export function toJson(table: Table, numbers: boolean): string[] {
  const names = table.columns.map(({ name }) => JSON.stringify(name));
  const numeric = table.cells.map((cells) => numbers && holdsNumbers(cells));
  const parts = ["["];
  for (let start = 0; start < table.rows.length; start += portion) {
    const lines: string[] = [];
    for (let row = start; row < Math.min(start + portion, table.rows.length); row += 1) {
      lines.push(`  { ${table.cells.map((cells, column) => `${names[column]}: ${numeric[column] && isPlainNumber(cells[row]) ? cells[row] : JSON.stringify(cells[row])}`).join(", ")} }`);
    }
    parts.push(`${start ? "," : ""}\n${lines.join(",\n")}`);
  }
  parts.push(table.rows.length ? "\n]\n" : "]\n");
  return parts;
}

/** Excel allows 31 characters and does without a few signs. */
export const sheetName = (name: string, spare: string): string => name.replace(/[\\/?*[\]:]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 31).trim() || spare;

/** What one sheet of a workbook can hold: rows below the headings, columns, and characters in a cell. */
export const bookRows = 1_048_575;
export const bookColumns = 16_384;
const longestCell = 32_767;
export const fitsBook = (rows: number, columns: number): boolean => rows <= bookRows && columns <= bookColumns;

/** Why a table cannot be written in the format that was asked for. */
export class WriteError extends Error {
  readonly problem = "tooLarge";
}

/** `cut` counts the texts that were too long for a cell. */
export async function toBook(sheets: readonly { name: string; table: Table }[], numbers: boolean): Promise<{ bytes: Uint8Array<ArrayBuffer>; cut: number }> {
  if (!sheets.every(({ table }) => fitsBook(table.rows.length, table.columns.length))) throw new WriteError();
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  const used = new Set<string>();
  let cut = 0;
  for (const { name: wanted, table } of sheets) {
    const text = (value: string): CellObject => {
      if (value.length <= longestCell) return { t: "s", v: value };
      cut += 1;
      return { t: "s", v: value.slice(0, longestCell) };
    };
    const numeric = table.cells.map((cells) => numbers && holdsNumbers(cells));
    const days = table.cells.map((cells) => numbers && holdsDays(cells));
    const cellOf = (value: string, column: number): CellObject | undefined => {
      if (value === "") return undefined;
      const day = days[column] ? excelDay(value) : null;
      if (day !== null) return { t: "n", v: day, z: "yyyy-mm-dd" };
      if (!numeric[column] || !isPlainNumber(value)) return text(value);
      // 12.50 is stored as the number 12.5 and shown with two places, as before.
      const places = value.split(".")[1]?.length ?? 0;
      return { t: "n", v: Number(value), ...(value.endsWith("0") && places && { z: `0.${"0".repeat(places)}` }) };
    };
    const data: (CellObject | undefined)[][] = [table.columns.map(({ name }) => text(name))];
    for (let row = 0; row < table.rows.length; row += 1) data.push(table.cells.map((cells, column) => cellOf(cells[row], column)));
    const sheet: WorkSheet = { "!type": "sheet", "!data": data as CellObject[][], "!ref": XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: table.rows.length, c: Math.max(0, table.columns.length - 1) } }) };
    // Columns as wide as what they hold, so the file opens readable.
    sheet["!cols"] = table.columns.map(({ name }, column) => ({ wch: Math.min(60, Math.max(8, 2 + table.cells[column].slice(0, 500).reduce((most, value) => Math.max(most, value.length), name.length))) }));
    let name = sheetName(wanted, "Sheet1");
    for (let count = 2; used.has(name.toLowerCase()); count += 1) name = `${sheetName(wanted, "Sheet1").slice(0, 27)} (${count})`;
    used.add(name.toLowerCase());
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  return { bytes: new Uint8Array(XLSX.write(book, { bookType: "xlsx", type: "array", compression: true }) as ArrayBuffer), cut };
}

/** A file that was made, and how many of its texts a cell of a workbook could not hold whole. */
export type Made = { file: Blob; cut: number };

/** A file with the clean table. Only a workbook can hold more than one. */
export async function toFile(sheets: readonly { name: string; table: Table }[], { kind, separator, mark, numbers }: ExportOptions): Promise<Made> {
  const type = typeFor(kind);
  if (kind === "xlsx") {
    const { bytes, cut } = await toBook(sheets, numbers);
    return { file: new Blob([bytes], { type }), cut };
  }
  return { file: new Blob(kind === "json" ? toJson(sheets[0].table, numbers) : toText(sheets[0].table, separator, mark), { type }), cut: 0 };
}
