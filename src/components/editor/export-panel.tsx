"use client";
import { ClipboardCopy, Download, ListChecks } from "lucide-react";
import { tooLargeText } from "@/components/faults";
import { endingFor, type ExportOptions, type FileKind, fitsBook, typeFor } from "@/engine/export";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { amount } from "@/lib/figures";
import { useLocale } from "@/use-locale";
import { PanelHead } from "./panel";
import { separatorName } from "./reading-panel";
import { Check, Choice, Segments, TextLine } from "./tools/fields";
import type { Desk } from "./use-desk";

/** The clean file: its name, its format, and what became of the old one. */
export function ExportPanel({ desk }: { desk: Desk }) {
  useLocale();
  const { file, options, shown, steps } = desk;
  const set = (more: Partial<ExportOptions>) => file.setOptions((now) => ({ ...now, ...more }));
  const sheets = file.opened?.sheets.length ?? 1;
  const changed = steps.reduce((sum, { id }) => {
    const outcome = desk.outcomeOf(id);
    return sum + (outcome?.unit === "cells" ? outcome.changed : 0);
  }, 0);
  const facts = shown
    ? [
        { name: t("Rows"), before: shown.opened.rows, after: shown.size.rows },
        { name: t("Columns"), before: shown.opened.columns.length, after: shown.size.columns },
        { name: t("Cells changed"), after: changed },
      ]
    : [];
  const ending = endingFor(options);
  const tooLarge = options.kind === "xlsx" && shown !== null && !fitsBook(shown.size.rows, shown.size.columns);
  return (
    <form
      className="side-form"
      aria-label={t("Download")}
      onSubmit={(event) => {
        event.preventDefault();
        desk.download();
      }}
    >
      <PanelHead desk={desk} title={t("Download")} icon={<Download size={26} aria-hidden="true" />} />
      <div className="side-body">
        <dl className="facts" data-user-content="">
          {facts.map(({ name, before, after }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {amount(after)} {before === undefined || before === after ? null : <small>{t("was {count}", { count: amount(before) })}</small>}
              </dd>
            </div>
          ))}
        </dl>
        {steps.length ? (
          <div className="export-list">
            <button type="button" className="text-button" onClick={desk.saveChanges} disabled={!shown || desk.making}>
              <ListChecks size={18} aria-hidden="true" />
              Save a list of all changes
            </button>
            <p className="side-note">Every cell with its old and new text, and every row that went.</p>
          </div>
        ) : null}
        <Segments<FileKind>
          legend="Format"
          value={options.kind}
          onChange={(kind) => set({ kind })}
          options={[
            { value: "csv", label: "CSV", note: t("Opens in every program") },
            { value: "xlsx", label: "Excel", note: t("A workbook, with numbers and dates as such") },
            { value: "json", label: "JSON", note: t("For developers") },
          ]}
        />
        <TextLine label="File name" value={desk.title} onChange={file.setTitle} ending={`.${ending}`} />
        {options.kind === "csv" ? (
          <>
            <Choice<ExportOptions["separator"]> label="Delimiter" value={options.separator} options={([",", ";", "\t", "|"] as const).map((sign) => ({ value: sign, label: separatorName(sign) }))} onChange={(separator) => set({ separator })} />
            <Check checked={options.mark} onChange={(mark) => set({ mark })} note="Makes accented characters display correctly when opened in Excel.">
              Excel-friendly UTF-8 (BOM)
            </Check>
            <p className="side-note">When Excel opens a CSV, it drops leading zeros, plus signs and the last digits of long numbers, and it calculates cells that begin with “=”. The Excel format keeps them.</p>
          </>
        ) : (
          <Check
            checked={options.numbers}
            onChange={(numbers) => set({ numbers })}
            note={
              options.kind === "xlsx"
                ? "Dates count when the whole column is written like 2026-12-31. Values with leading zeros, a “+” or more than 15 digits always stay text, so phone numbers and IDs are preserved."
                : "Values with leading zeros, a “+” or more than 15 digits always stay text, so phone numbers and IDs are preserved."
            }
          >
            {options.kind === "xlsx" ? "Store plain numbers as numbers and dates as dates" : "Store plain numbers as numbers"}
          </Check>
        )}
        {options.kind === "xlsx" && sheets > 1 ? (
          <Check checked={desk.allSheets} onChange={desk.setAllSheets}>
            All worksheets, each with its own steps
          </Check>
        ) : null}
        <div className="button-row">
          <SendMenu like={{ name: desk.cleanName, type: typeFor(options.kind) }} make={desk.makeFile} className="btn" disabled={!shown || tooLarge} />
          <button type="button" className="btn" onClick={desk.copyTable} disabled={!shown}>
            <ClipboardCopy size={18} aria-hidden="true" />
            Copy the table
          </button>
        </div>
      </div>
      <div className="side-foot">
        {tooLarge ? <p className="form-fault">{tooLargeText}</p> : null}
        <button type="submit" className="btn btn-main" disabled={!shown || desk.making || tooLarge} data-user-content="">
          <Download size={19} aria-hidden="true" />
          {desk.making ? t("Making the file…") : t("Download {format}", { format: ending.toUpperCase() })}
        </button>
        <p className="side-note">The file is created on your device; nothing is uploaded.</p>
      </div>
    </form>
  );
}
