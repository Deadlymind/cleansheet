"use client";
import { Check, CloudOff } from "lucide-react";
import { Spaced } from "@/components/marks";
import { addUp } from "@/engine/numbers";
import { countValues } from "@/engine/table";
import { t } from "@/i18n";
import { amount, counted } from "@/lib/figures";
import { useLocale } from "@/use-locale";
import { crumpling, findingLooks, stainName } from "./finding-words";
import { separatorName, shortEncoding } from "./reading-panel";
import { cellsIn } from "./selection";
import { useAnswer } from "./use-answer";
import type { Desk } from "./use-desk";

/** The numbers among the selected cells, as long as there are only a few and all of them are on screen. */
function sumOf({ box, source, shown, report }: Desk): number | null {
  if (!box || cellsIn(box) > 2000) return null;
  const rows: (readonly string[])[] = [];
  for (let row = box.top; row <= box.bottom; row += 1) {
    const cells = source.row(row)?.cells;
    if (!cells) return null;
    rows.push(cells);
  }
  // What 1.234 means is up to the whole column, and not to the few cells of it that are selected.
  const parts = (shown?.columns ?? []).slice(box.left, box.right + 1).map(({ id }, across) => ({
    counts: countValues(rows.map((cells) => cells[box.left + across])),
    decimal: report?.profiles[report.columns.findIndex((column) => column.id === id)]?.decimal ?? null,
  }));
  const sums = parts.map(({ counts, decimal }) => addUp(counts, decimal)).filter(({ cells }) => cells > 0);
  // Euros in one column and dollars in the next do not add up either.
  const alike = addUp(parts.flatMap(({ counts }) => [...counts]), ".").sum !== null;
  const count = sums.reduce((sum, { cells }) => sum + cells, 0);
  return count > 1 && alike ? sums.reduce<number | null>((all, { sum }) => (all === null || sum === null ? null : all + sum), 0) : null;
}

/** What is wrong with the active cell, or nothing. */
function troubleIn({ selection: { active }, shown, source, report, trial }: Desk): string | null {
  const row = active.row < 0 ? undefined : source.row(active.row);
  const id = shown?.columns[active.column]?.id;
  const stain = row?.stains?.[active.column];
  if (stain) return stainName(stain);
  if (row?.state === "double") return t("The same as a row above");
  const crease = trial || !row?.cells[active.column] ? undefined : report?.findings.find(({ kind, column }) => column === id && crumpling.has(kind));
  return crease ? t(findingLooks[crease.kind].name) : null;
}

/** The text that the file has for the active cell, when the steps have made something else of it. */
function useOrigin({ selection: { active }, shown, source, seen }: Desk): string | null {
  const row = active.row < 0 ? undefined : source.row(active.row);
  const column = shown?.columns[active.column]?.id;
  const { value, fresh } = useAnswer(JSON.stringify([seen.file, seen.ask?.sheet, seen.ask?.reading, row?.id, column]), async () =>
    row && column !== undefined ? (await source.machine.call("origin", { rows: [row.id], columns: [column] }))[0][0] : null,
  );
  return fresh && value !== null && value !== row?.cells[active.column] ? value : null;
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
  const trouble = troubleIn(desk);
  const origin = useOrigin(desk);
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
            <span className="status-text" dir="auto">
              <Spaced text={text.slice(0, 400)} />
            </span>
            {trouble ? <span className="status-trouble">{trouble}</span> : null}
            {origin === null ? null : (
              <span className="status-origin">
                <Spaced text={t("In the file: {text}", { text: origin.trim() ? origin.slice(0, 400) : t("(empty)") })} />
              </span>
            )}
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
      ) : file.savedAt || file.pending || !file.opened?.sample ? (
        <p className="status-saved" data-pending={file.pending || undefined}>
          <Check size={17} strokeWidth={2.6} aria-hidden="true" />
          {/* Both keep their room, so that nothing beside them moves. */}
          <span className="status-either">
            <span>{t("Kept in this browser")}</span>
            <span>{t("Saving…")}</span>
          </span>
        </p>
      ) : (
        <p className="status-saved">{t("Sample data")}</p>
      )}
    </footer>
  );
}
