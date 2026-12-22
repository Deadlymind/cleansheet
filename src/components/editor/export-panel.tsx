"use client";
import { ClipboardCopy, Download } from "lucide-react";
import type { ExportOptions, FileKind } from "@/engine/export";
import { typeFor } from "@/engine/export";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { amount } from "@/lib/figures";
import { useLocale } from "@/use-locale";
import { PanelHead } from "./panel";
import { separatorName } from "./reading-panel";
import { Check, Choice, Radios, TextLine } from "./tools/fields";
import type { Desk } from "./use-desk";

/** The clean file: its name, its format, and what became of the old one. */
export function ExportPanel({ desk }: { desk: Desk }) {
  useLocale();
  const { file, options, shown, steps } = desk;
  const set = (more: Partial<ExportOptions>) => file.setOptions((now) => ({ ...now, ...more }));
  const sheets = file.opened?.sheets.length ?? 1;
  const done = steps.filter(({ off }) => !off).length;
  const changed = desk.steps.reduce((sum, { id }) => {
    const outcome = desk.outcomeOf(id);
    return sum + (outcome?.unit === "cells" ? outcome.changed : 0);
  }, 0);
  const facts = shown
    ? [
        { name: t("Rows"), before: shown.opened.rows, after: shown.size.rows },
        { name: t("Columns"), before: shown.opened.columns.length, after: shown.size.columns },
      ]
    : [];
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
        <table className="receipt" data-user-content="">
          <thead>
            <tr>
              <td />
              <th scope="col">{t("Before")}</th>
              <th scope="col">{t("After")}</th>
            </tr>
          </thead>
          <tbody>
            {facts.map(({ name, before, after }) => (
              <tr key={name} data-changed={before !== after || undefined}>
                <th scope="row">{name}</th>
                <td>{amount(before)}</td>
                <td>{amount(after)}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">{t("Cells changed")}</th>
              <td colSpan={2}>{amount(changed)}</td>
            </tr>
            <tr>
              <th scope="row">{t("Steps")}</th>
              <td colSpan={2}>{amount(done)}</td>
            </tr>
          </tbody>
        </table>
        <TextLine label="File name" value={desk.title} onChange={file.setTitle} />
        <Radios<FileKind>
          legend="Format"
          value={options.kind}
          onChange={(kind) => set({ kind })}
          options={[
            { value: "csv", label: "CSV", note: t("Opens in every program") },
            { value: "xlsx", label: "Excel", note: t("A workbook, with numbers as numbers") },
            { value: "json", label: "JSON", note: t("For developers") },
          ]}
        />
        {options.kind === "csv" ? (
          <>
            <Choice<ExportOptions["separator"]> label="Delimiter" value={options.separator} options={([",", ";", "\t", "|"] as const).map((sign) => ({ value: sign, label: separatorName(sign) }))} onChange={(separator) => set({ separator })} />
            <Check checked={options.mark} onChange={(mark) => set({ mark })} note="Makes accented characters display correctly when opened in Excel.">
              Excel-friendly UTF-8 (BOM)
            </Check>
          </>
        ) : (
          <Check checked={options.numbers} onChange={(numbers) => set({ numbers })} note="Values with leading zeros, a “+” or more than 15 digits always stay text, so phone numbers and IDs are preserved.">
            Store plain numbers as numbers
          </Check>
        )}
        {options.kind === "xlsx" && sheets > 1 ? (
          <Check checked={desk.allSheets} onChange={desk.setAllSheets}>
            All worksheets, each with its own steps
          </Check>
        ) : null}
        <div className="button-row">
          <SendMenu like={{ name: desk.cleanName, type: typeFor(options.kind) }} make={desk.makeFile} className="btn" disabled={!shown} />
          <button type="button" className="btn" onClick={desk.copyTable} disabled={!shown}>
            <ClipboardCopy size={18} aria-hidden="true" />
            Copy the table
          </button>
        </div>
      </div>
      <div className="side-foot">
        <button type="submit" className="btn btn-main" disabled={!shown || desk.making} data-user-content="">
          <Download size={19} aria-hidden="true" />
          {desk.making ? t("Making the file…") : t("Download {name}", { name: desk.cleanName })}
        </button>
        <p className="side-note">The file is created on your device; nothing is uploaded.</p>
      </div>
    </form>
  );
}
