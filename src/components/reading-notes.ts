/** Says what a file did not make clear by itself, and what was left out or named while it was read. */
import type { Found, Reading } from "@/engine/read";
import { t } from "@/i18n";
import { amount, counted } from "@/lib/figures";

export const openQuoteText = (line: number): string =>
  t("A quotation mark in line {line} is never closed. Everything after it has ended up in one cell. If the mark is just a character, mend it in the file first.", { line: amount(line) });

/** `chosen` is what somebody has settled already. Nobody needs to be told about that. */
export function readingNotes({ separator, heading, unsure, above, doubled, unnamed, astray, formulas, openQuote }: Found, chosen: Reading = {}): string[] {
  const own = chosen.heading !== undefined;
  const line = amount(astray.line);
  return [
    openQuote ? openQuoteText(openQuote) : "",
    heading === 0 && !own ? t("The first line looks like data, so the columns have numbers instead of names.") : "",
    heading > 0 && unsure ? t("Line {line} was taken for the headings, but it could be data as well.", { line: amount(heading) }) : "",
    above && !own ? counted(above, "{count} line above the headings was left out.", "{count} lines above the headings were left out.") : "",
    !astray.rows
      ? ""
      : separator === "fixed"
        ? counted(astray.rows, "In {count} line a word goes over the edge of its column, first in line {line}.", "In {count} lines a word goes over the edge of its column, first in line {line}.", { line })
        : counted(astray.rows, "{count} row has more cells than there are headings, first in line {line}. They may stand in the wrong columns.", "{count} rows have more cells than there are headings, first in line {line}. They may stand in the wrong columns.", { line }),
    doubled ? counted(doubled, "{count} heading was there twice, so it got a number.", "{count} headings were there more than once, so they got a number.") : "",
    unnamed ? counted(unnamed, "{count} column has no heading, so it got a number.", "{count} columns have no heading, so they got a number.") : "",
    formulas ? counted(formulas, "{count} formula has no result in this file, so you see the formula itself.", "{count} formulas have no result in this file, so you see the formulas themselves.") : "",
  ].filter(Boolean);
}
