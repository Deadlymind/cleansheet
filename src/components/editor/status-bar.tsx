"use client";
import { Check, CloudOff } from "lucide-react";
import { readNumber, toNumber } from "@/engine/numbers";
import { t } from "@/i18n";
import { amount, counted } from "@/lib/figures";
import { useLocale } from "@/use-locale";
import { separatorName, shortEncoding } from "./reading-panel";
import { cellsIn } from "./selection";
import type { Desk } from "./use-desk";

/** The numbers among the selected cells, as long as there are only a few and all of them are on screen. */
function sumOf({ box, source }: Desk): number | null {
  if (!box || cellsIn(box) > 2000) return null;
  let sum = 0;
  let count = 0;
  for (let row = box.top; row <= box.bottom; row += 1) {
    const cells = source.row(row)?.cells;
    if (!cells) return null;
    for (const cell of cells.slice(box.left, box.right + 1)) {
      const number = readNumber(cell) ? toNumber(cell) : null;
      if (number === null) continue;
      sum += number;
      count += 1;
    }
  }
  return count > 1 ? sum : null;
}

/** The lower edge: how much there is, what is selected, and whether it is safe. */
export function StatusBar({ desk }: { desk: Desk }) {
  useLocale();
  const { shown, size, selection, box, file, trial } = desk;
  const cells = cellsIn(box);
  const { row, column } = selection.active;
  const here = shown?.columns[column];
  const text = row < 0 ? "" : (desk.source.row(row)?.cells[column] ?? "");
  const all = trial?.step ? (shown?.trial?.size.before ?? shown?.rows ?? 0) : (shown?.size.rows ?? 0);
  const rows = box ? box.bottom - box.top + 1 : 0;
  const columns = box ? box.right - box.left + 1 : 0;
  const sum = cells > 1 ? sumOf(desk) : null;
  return (
    <footer className="status" data-user-content="">
      <p className="status-size">
        {shown ? (size.rows < all ? t("{shown} of {total} rows", { shown: amount(size.rows), total: amount(all) }) : counted(size.rows, "{count} row", "{count} rows")) : ""}
        {shown ? <span>{counted(shown.columns.length, "{count} column", "{count} columns")}</span> : null}
      </p>
      <div className="status-cell">
        {selection.kind === "rows" && box ? (
          <>
            <strong>{counted(rows, "{count} row selected", "{count} rows selected")}</strong>
            <button type="button" className="status-button" onClick={() => desk.deleteRows()}>
              {rows > 1 ? counted(rows, "Delete {count} row", "Delete {count} rows") : t("Delete row")}
            </button>
          </>
        ) : selection.kind === "columns" && box && columns > 1 ? (
          <>
            <strong>{counted(columns, "{count} column selected", "{count} columns selected")}</strong>
            <button type="button" className="status-button" onClick={desk.deleteSelected}>
              {t("Delete columns")}
            </button>
          </>
        ) : selection.kind === "cells" && cells > 1 ? (
          <>
            <strong>{counted(cells, "{count} cell selected", "{count} cells selected")}</strong>
            {sum === null ? null : <span>{t("Sum {sum}", { sum: amount(sum) })}</span>}
          </>
        ) : here ? (
          <>
            <strong dir="auto">{here.name}</strong>
            <span dir="auto">{text}</span>
          </>
        ) : null}
      </div>
      {shown ? (
        <button type="button" className="status-button status-reading" onClick={() => desk.show({ kind: "reading" })} title={t("How this file is read")}>
          {[...(shown.found.encoding ? [shortEncoding(shown.found.encoding)] : []), ...(shown.found.encoding ? [separatorName(shown.found.separator)] : [])].join(", ") || t("Workbook")}
        </button>
      ) : null}
      {file.refused ? (
        <p className="status-saved" data-refused="">
          <CloudOff size={17} aria-hidden="true" />
          {t("Not kept: this browser gives the page no room")}
        </p>
      ) : file.savedAt || !file.opened?.sample ? (
        <p className="status-saved">
          <Check size={17} strokeWidth={2.6} aria-hidden="true" />
          {t("Kept in this browser")}
        </p>
      ) : (
        <p className="status-saved">{t("Sample data")}</p>
      )}
    </footer>
  );
}
