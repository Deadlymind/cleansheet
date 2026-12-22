"use client";
import { ScanText } from "lucide-react";
import { encodings, isBook, separators } from "@/engine/read";
import { locale, t } from "@/i18n";
import { amount } from "@/lib/figures";
import { useLocale } from "@/use-locale";
import { PanelHead } from "./panel";
import { Choice } from "./tools/fields";
import type { Desk } from "./use-desk";

const plainNames: Partial<Record<string, string>> = { "utf-8": "UTF-8", "utf-16le": "UTF-16", "utf-16be": "UTF-16 BE", shift_jis: "Shift JIS", gb18030: "GB 18030", big5: "Big5", "euc-kr": "EUC-KR", macintosh: "Mac OS Roman" };
export const shortEncoding = (id: string): string => plainNames[id] ?? id.replace("windows", "Windows");
/** An encoding with the languages it was made for: names like windows-1251 say little to most people. */
function encodingName({ id, languages }: (typeof encodings)[number]): string {
  const name = shortEncoding(id);
  if (!languages.length) return name;
  const names = new Intl.DisplayNames(locale(), { type: "language" });
  const some = languages.slice(0, 3).map((language) => names.of(language) ?? language);
  return `${name} (${some.join(", ")}${languages.length > 3 ? " …" : ""})`;
}
export function separatorName(separator: string): string {
  const names: Partial<Record<string, string>> = { ",": t("Comma ( , )"), ";": t("Semicolon ( ; )"), "\t": t("Tab (TSV)"), "|": t("Pipe ( | )"), "": t("None: each line is one cell") };
  return names[separator] ?? separator;
}

/** How the file was understood, and how to put it right when that went wrong. */
export function ReadingPanel({ desk }: { desk: Desk }) {
  useLocale();
  const { shown, seen, reading } = desk;
  const file = desk.file.opened?.file.name ?? "";
  const found = shown?.found;
  const encoding = reading.encoding ?? found?.encoding ?? "utf-8";
  const separator = reading.separator ?? found?.separator ?? ",";
  const heading = reading.heading ?? found?.heading ?? 1;
  const lines = shown?.lines ?? [];
  const own = Object.keys(reading).length > 0;
  return (
    <>
      <PanelHead desk={desk} title={t("How this file is read")} icon={<ScanText size={26} aria-hidden="true" />} />
      <div className="side-body">
        {found?.openQuote ? (
          <p className="warning" role="alert" data-user-content="">
            {t("A quotation mark in line {line} is never closed. Everything after it has ended up in one cell. If the mark is just a character, mend it in the file first.", { line: amount(found.openQuote) })}
          </p>
        ) : null}
        {isBook(file) ? (
          <p className="side-note">A workbook says itself how it is written. Only the headings have to be found.</p>
        ) : (
          <>
            <p className="side-note">Change this when letters look wrong or everything stands in one column.</p>
            <Choice label="Letters are saved as" value={encoding} options={encodings.map((one) => ({ value: one.id, label: encodingName(one) }))} onChange={(id) => desk.read({ encoding: id })} />
            <Choice label="Columns are separated by" value={separator} options={separators.map((sign) => ({ value: sign as string, label: separatorName(sign) }))} onChange={(sign) => desk.read({ separator: sign })} />
          </>
        )}
        <fieldset className="form-set">
          <legend className="form-name">Line with the headings</legend>
          <div className="heading-lines" data-user-content="">
            {lines.map((line, index) => (
              <label key={index} className="check">
                <input type="radio" name="heading" checked={heading === index + 1} onChange={() => desk.read({ heading: index + 1 })} />
                <span>
                  {line.some((cell) => cell.trim()) ? (
                    line.slice(0, 8).map((cell, place) => (
                      <i key={place} dir="auto">
                        {cell.slice(0, 60)}
                      </i>
                    ))
                  ) : (
                    <em>{t("Empty line")}</em>
                  )}
                </span>
              </label>
            ))}
            {heading > lines.length ? (
              <label className="check">
                <input type="radio" name="heading" checked readOnly />
                <span>{t("Line {line}", { line: amount(heading) })}</span>
              </label>
            ) : null}
            <label className="check">
              <input type="radio" name="heading" checked={heading === 0} onChange={() => desk.read({ heading: 0 })} />
              <span>{t("There are no headings")}</span>
            </label>
          </div>
        </fieldset>
        {seen.fault ? null : <p className="side-note">Lines above the headings are left out. The steps you have done stay in the list.</p>}
      </div>
      <div className="side-foot">
        <button type="button" className="btn" disabled={!own} onClick={desk.readAgain}>
          Find out again
        </button>
      </div>
    </>
  );
}
