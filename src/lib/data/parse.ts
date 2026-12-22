import { locale, t } from "@/i18n";
import { display, type Message } from "./display";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { type Column, type Dataset, type SourceKind, newColumnId } from "./types";

export const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB
export const ACCEPTED_EXTENSIONS = [".csv", ".tsv", ".txt", ".xlsx", ".xlsm", ".xls", ".ods"];
export const ACCEPT_ATTRIBUTE = [
  ...ACCEPTED_EXTENSIONS,
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
].join(",");

export class FileParseError extends Error {
  constructor(readonly details: Message) {
    super(display(details));
    this.name = "FileParseError";
  }
}

export type ParsedFile =
  | { kind: "csv"; dataset: Dataset; delimiter: string }
  | { kind: "xlsx"; workbook: XLSX.WorkBook; sheetNames: string[] };

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

export function detectKind(name: string): SourceKind | null {
  const ext = extensionOf(name);
  if ([".csv", ".tsv", ".txt"].includes(ext)) return "csv";
  if ([".xlsx", ".xlsm", ".xls", ".ods"].includes(ext)) return "xlsx";
  return null;
}

export function formatBytes(bytes: number): string {
  if (locale() !== "en") {
    const unit = bytes < 1024 ? "byte" : bytes < 1024 ** 2 ? "kilobyte" : "megabyte";
    const scale = unit === "byte" ? 1 : unit === "kilobyte" ? 1024 : 1024 ** 2;
    return new Intl.NumberFormat(locale(), { style: "unit", unit, maximumFractionDigits: 1 }).format(bytes / scale);
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Builds a dataset from a 2D array whose first non-empty row is the header. */
export function datasetFromMatrix(matrix: string[][]): Dataset {
  let start = 0;
  while (start < matrix.length && matrix[start].every((v) => v.trim() === "")) start++;
  if (start >= matrix.length) {
    throw new FileParseError("The file does not contain any data.");
  }

  const headerRow = matrix[start];
  const body = matrix.slice(start + 1);
  let width = headerRow.length;
  for (const row of body) if (row.length > width) width = row.length;

  // Drop trailing columns that are completely empty in the header and body
  // (common in CSVs exported with a trailing delimiter).
  while (
    width > 1 &&
    (headerRow[width - 1] ?? "").trim() === "" &&
    body.every((row) => (row[width - 1] ?? "").trim() === "")
  ) {
    width--;
  }

  const used = new Map<string, number>();
  const columns: Column[] = [];
  for (let c = 0; c < width; c++) {
    const header = (headerRow[c] ?? "").trim();
    const fallback = () => t("Column {index}", { index: c + 1 });
    let name = header || fallback();
    const seen = used.get(name.toLowerCase()) ?? 0;
    used.set(name.toLowerCase(), seen + 1);
    if (seen > 0) name = `${name} (${seen + 1})`;
    columns.push({ id: newColumnId(), name, ...(!header && { generated: () => seen ? `${fallback()} (${seen + 1})` : fallback() }) });
  }

  // A trailing newline yields a row with a single empty value. Drop those so
  // the stats don't report phantom empty rows. Rows such as ",,," are real
  // (empty) records and are kept.
  let end = body.length;
  while (end > 0 && body[end - 1].length <= 1 && (body[end - 1][0] ?? "") === "") end--;

  const rows = new Array<string[]>(end);
  for (let r = 0; r < end; r++) {
    const src = body[r];
    const out = new Array<string>(width);
    for (let c = 0; c < width; c++) out[c] = src[c] ?? "";
    rows[r] = out;
  }

  return { columns, rows };
}

function decodeText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  // Excel's "Unicode Text" export is UTF-16 with a byte-order mark; read it before the binary sniff sees its NUL bytes.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  // Quick binary sniff: NUL bytes almost never appear in real text files.
  const sample = bytes.subarray(0, Math.min(bytes.length, 8000));
  let nul = 0;
  for (const b of sample) if (b === 0) nul++;
  if (nul > 8) {
    throw new FileParseError(
      "This file looks binary, not like a CSV. If it is an Excel workbook, give it an .xlsx extension.",
    );
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function parseCsvText(text: string, delimiterHint?: string): { dataset: Dataset; delimiter: string } {
  // One row ending for the whole file: PapaParse picks a single style, so a file that mixes CRLF and LF had
  // its rows fused together.
  text = text.replace(/\r\n?/g, "\n");
  // Excel's "sep=;" first line names the delimiter; it is not data.
  const sep = /^sep=(.)\n/i.exec(text);
  if (sep) {
    text = text.slice(sep[0].length);
    delimiterHint ??= sep[1];
  }
  if (text.trim() === "") throw new FileParseError("The file is empty.");
  // Guess the delimiter with empty lines skipped: a trailing or blank line otherwise drags the guess for a
  // two-column tab or semicolon file back to a comma.
  const delimiter =
    delimiterHint ??
    Papa.parse<string[]>(text, { preview: 50, skipEmptyLines: true, delimitersToGuess: [",", ";", "\t", "|"] }).meta.delimiter;
  const result = Papa.parse<string[]>(text, {
    header: false,
    dynamicTyping: false, // keep every value as text, so leading zeros survive
    skipEmptyLines: false,
    delimiter,
    delimitersToGuess: [",", ";", "\t", "|"],
  });
  const fatal = result.errors.find((e) => e.type === "Quotes" && result.data.length <= 1);
  if (fatal) throw new FileParseError(() => locale() === "en" ? `Could not read the CSV: ${fatal.message}.` : t("Could not read the CSV. Check the quotation marks."));
  if (result.data.length === 0) throw new FileParseError("The file does not contain any rows.");
  return { dataset: datasetFromMatrix(result.data), delimiter: result.meta.delimiter };
}

function cellToString(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return "";
  switch (cell.t) {
    case "s":
      return String(cell.v);
    case "b":
      return cell.v ? "TRUE" : "FALSE";
    case "e":
      return cell.w ?? "";
    case "d":
      // Excel's default date-time format shows a two-digit year in US order; write it as ISO, like the
      // date-only default.
      if (cell.z === "m/d/yy h:mm" && cell.v instanceof Date) return XLSX.SSF.format("yyyy-mm-dd hh:mm", cell.v);
      return cell.w ?? (cell.v instanceof Date ? cell.v.toISOString().slice(0, 10) : String(cell.v));
    case "n": {
      const v = cell.v as number;
      const fmt = typeof cell.z === "string" ? cell.z : "General";
      // For plain integers in the General format, the raw value is the most
      // faithful text (formatted text may switch to scientific notation).
      // The same holds for decimals: the display text is cut to 11 characters (40.712775897 shows as 40.7127759).
      if (fmt === "General") return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(15)));
      // Custom formats such as "00000" exist to show leading zeros: keep them.
      return cell.w ?? String(v);
    }
    default:
      return cell.w ?? String(cell.v);
  }
}

export function sheetToDataset(workbook: XLSX.WorkBook, sheetName: string): Dataset {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new FileParseError(() => t('Worksheet "{name}" was not found.', { name: sheetName }));
  const ref = sheet["!ref"];
  if (!ref) throw new FileParseError(() => t('Worksheet "{name}" is empty.', { name: sheetName }));
  const range = XLSX.utils.decode_range(ref);
  const matrix: string[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      row.push(cellToString(sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined));
    }
    matrix.push(row);
  }
  if (matrix.length === 0) throw new FileParseError(() => t('Worksheet "{name}" is empty.', { name: sheetName }));
  return datasetFromMatrix(matrix);
}

export function parseWorkbookBuffer(buffer: ArrayBuffer): { workbook: XLSX.WorkBook; sheetNames: string[] } {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: "array", cellDates: true, cellNF: true, cellText: true, dense: false, dateNF: "yyyy-mm-dd" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/password|encrypt/i.test(msg)) {
      throw new FileParseError("This workbook is password protected. Remove the password in Excel and try again.");
    }
    throw new FileParseError("This file could not be read as an Excel workbook. It may be damaged.");
  }
  const sheetNames = workbook.SheetNames.filter((n) => workbook.Sheets[n]?.["!ref"]);
  if (sheetNames.length === 0) throw new FileParseError("The workbook has no worksheets with data.");
  return { workbook, sheetNames };
}

export async function parseFile(file: File): Promise<ParsedFile> {
  const { name, size } = file;
  const kind = detectKind(name);
  if (!kind) {
    throw new FileParseError(
      () => t('"{file}" is not a supported file. Use a CSV (.csv, .tsv, .txt) or Excel (.xlsx, .xls, .ods) file.', { file: name }),
    );
  }
  if (file.size === 0) throw new FileParseError("The file is empty.");
  if (file.size > MAX_FILE_BYTES) {
    throw new FileParseError(
      () => t("The file is {size}. CleanSheet handles files up to {limit} in the browser.", { size: formatBytes(size), limit: formatBytes(MAX_FILE_BYTES) }),
    );
  }
  const buffer = await file.arrayBuffer();
  if (kind === "csv") {
    const text = decodeText(buffer);
    const isTsv = extensionOf(file.name) === ".tsv";
    const { dataset, delimiter } = parseCsvText(text, isTsv ? "\t" : undefined);
    return { kind: "csv", dataset, delimiter };
  }
  assertWorkbookSignature(buffer, extensionOf(file.name));
  const { workbook, sheetNames } = parseWorkbookBuffer(buffer);
  return { kind: "xlsx", workbook, sheetNames };
}

/**
 * SheetJS will happily read plain text as a one-column sheet, so check the
 * file signature first: .xlsx/.xlsm/.ods are ZIP archives and .xls is an OLE
 * compound file (or, for old exports, XML/HTML text).
 */
function assertWorkbookSignature(buffer: ArrayBuffer, ext: string) {
  const b = new Uint8Array(buffer.slice(0, 8));
  const isZip = b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
  const isOle = b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
  const head = new TextDecoder("utf-8").decode(new Uint8Array(buffer.slice(0, 512))).trimStart().toLowerCase();
  const isMarkup = head.startsWith("<") || head.startsWith("﻿<");
  const ok = ext === ".xls" ? isOle || isZip || isMarkup : isZip || isOle;
  if (!ok) {
    throw new FileParseError(
      () => t("This file has a {ext} extension but is not a valid Excel workbook. If it is a CSV, rename it to .csv.", { ext }),
    );
  }
}
