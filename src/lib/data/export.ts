import { t } from "@/i18n";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { Dataset } from "./types";

export interface CsvExportOptions {
  delimiter: "," | ";" | "\t" | "|";
  /** Adds a UTF-8 byte order mark so Excel detects the encoding. */
  bom: boolean;
}

export interface XlsxExportOptions {
  sheetName: string;
  /**
   * When true, values that look like plain numbers (no leading zeros, at most
   * 15 digits) are written as numbers. Anything else, including phone numbers
   * with leading zeros or a "+", stays text.
   */
  detectNumbers: boolean;
}

export function toCsv(ds: Dataset, o: CsvExportOptions): string {
  const csv = Papa.unparse(
    { fields: ds.columns.map((c) => c.name), data: ds.rows },
    { delimiter: o.delimiter, newline: "\r\n", quotes: false, escapeFormulae: false },
  );
  return (o.bom ? "﻿" : "") + csv;
}

// Only values that survive the trip: 1.10 would come back as 1.1, and a 12-digit phone number would show as 4.47911E+11.
const SAFE_NUMBER_RE = /^-?(0|[1-9]\d{0,10})(\.\d*[1-9])?$/;

export function isSafeNumber(v: string): boolean {
  if (!SAFE_NUMBER_RE.test(v)) return false;
  return v.replace(/[-.]/g, "").length <= 15;
}

export function toWorkbook(ds: Dataset, o: XlsxExportOptions): XLSX.WorkBook {
  const aoa: (string | number)[][] = [ds.columns.map((c) => c.name)];
  // A column with one ID-like value (leading zero, "+", 12 or more digits) stays text in every row, so ZIP
  // and phone columns are not half numbers and half text.
  const textCols = ds.columns.map((_, c) => o.detectNumbers && ds.rows.some((r) => /^(0\d+|\+\d+|\d{12,})$/.test(r[c])));
  for (const row of ds.rows) {
    aoa.push(o.detectNumbers ? row.map((v, c) => (!textCols[c] && isSafeNumber(v) ? Number(v) : v)) : row.slice());
  }
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  // Size columns to their content (capped) so the file opens readable.
  sheet["!cols"] = ds.columns.map((col, c) => {
    let max = col.name.length;
    for (let r = 0; r < Math.min(ds.rows.length, 500); r++) max = Math.max(max, ds.rows[r][c].length);
    return { wch: Math.min(Math.max(max + 2, 8), 60) };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, sanitizeSheetName(o.sheetName));
  return wb;
}

export function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31);
  return cleaned || t("Sheet1");
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "-").trim() || t("cleansheet-export");
}

export function baseName(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsv(ds: Dataset, fileName: string, o: CsvExportOptions) {
  const ext = o.delimiter === "\t" ? ".tsv" : ".csv";
  const name = sanitizeFileName(fileName).replace(/\.(csv|tsv|txt)$/i, "") + ext;
  triggerDownload(new Blob([toCsv(ds, o)], { type: "text/csv;charset=utf-8" }), name);
  return name;
}

export function downloadXlsx(ds: Dataset, fileName: string, o: XlsxExportOptions) {
  const name = sanitizeFileName(fileName).replace(/\.xlsx$/i, "") + ".xlsx";
  const data = XLSX.write(toWorkbook(ds, o), { bookType: "xlsx", type: "array", compression: true }) as ArrayBuffer;
  triggerDownload(
    new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    name,
  );
  return name;
}
