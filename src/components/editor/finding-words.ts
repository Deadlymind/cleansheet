/** Puts findings into words: what kind of dirt it is, and where. */
import type { SymbolName } from "@/components/symbols";
import { countText } from "@/components/steps/words";
import type { Finding, FindingKind } from "@/engine/findings";
import type { Stain } from "@/machine/types";
import { locale, plural, t } from "@/i18n";
import { counted } from "@/lib/figures";
import type { ToolKind } from "./tools/start-job";

/** The names are English texts; `t()` or the page translates them. */
export const findingLooks: Record<FindingKind, { name: string; symbol: SymbolName }> = {
  letters: { name: "Garbled letters", symbol: "letters" },
  spaces: { name: "Stray spaces", symbol: "spaces" },
  breaks: { name: "Line breaks in cells", symbol: "spaces" },
  fillers: { name: "Words for nothing", symbol: "fillers" },
  blankRows: { name: "Empty rows", symbol: "blankRows" },
  blankColumns: { name: "Empty columns", symbol: "blankColumns" },
  phones: { name: "Mixed phone numbers", symbol: "phones" },
  dates: { name: "Mixed dates", symbol: "dates" },
  numbers: { name: "Mixed numbers", symbol: "numbers" },
  emails: { name: "Capitals in addresses", symbol: "case" },
  case: { name: "Shouting and mumbling", symbol: "case" },
  similar: { name: "Odd spellings", symbol: "similar" },
  doubles: { name: "Duplicate rows", symbol: "doubles" },
  sameKey: { name: "Repeated entries", symbol: "doubles" },
  strays: { name: "Cells that do not fit", symbol: "odd" },
  lost: { name: "Lost letters", symbol: "letters" },
};

/** Findings about how a column is written. Its cells are shown crumpled. */
export const crumpling: ReadonlySet<FindingKind> = new Set(["phones", "dates", "numbers"]);

/** Why there is a ring around a cell. */
export function stainName(stain: Stain): string {
  switch (stain) {
    case "spaces":
      return t("Stray spaces");
    case "letters":
      return t("Garbled letters");
    case "spelling":
      return t("Odd spelling");
    case "lost":
      return t("Lost letters");
    case "stray":
      return t("Does not fit in this column");
    case "doubtful":
      return t("Can be read in two ways");
    case "unread":
      return t("Cannot be read");
    case "broken":
      return t("Breaks the rule");
  }
}

const listed = (texts: readonly string[]): string => new Intl.ListFormat(locale(), { type: "unit" }).format(texts);

/** Where it is and how much of it: "Phone, 143 cells". */
export function findingPlace({ column, columns, count, unit }: Finding, nameOf: (id: string) => string): string {
  const where = column ? [nameOf(column)] : columns > 1 && unit === "cells" ? [plural(columns, "{count} column", "{count} columns")] : [];
  return listed([...where, countText(count, unit)]);
}

/** Spellings that are only close to each other. They may be two things, so each of them has to be looked at. */
export const mayDiffer = ({ kind, ticked }: Finding): boolean => kind === "similar" && !ticked;

/** What to think about it: what a wash cannot decide, and what it takes away. */
export function findingStory(finding: Finding): string {
  const { kind, doubtful, open, sign } = finding;
  switch (kind) {
    case "phones":
      return open ? counted(open, "{count} number does not say its country. Look closer to name it.", "{count} numbers do not say their country. Look closer to name it.") : "";
    case "dates":
      return doubtful ? counted(doubtful, "{count} date can be read in more than one way. Look closer to decide.", "{count} dates can be read in more than one way. Look closer to decide.") : "";
    case "numbers":
      if (doubtful) return counted(doubtful, "{count} number can be read in more than one way. Look closer to decide.", "{count} numbers can be read in more than one way. Look closer to decide.");
      return sign ? t("“{sign}” comes off, so that the numbers can be added up.", { sign }) : "";
    case "similar":
      if (mayDiffer(finding)) return t("They may mean the same. Only you can tell.");
      return doubtful ? counted(doubtful, "{count} more cell is spelled almost the same. Look closer to decide.", "{count} more cells are spelled almost the same. Look closer to decide.") : "";
    case "sameKey":
      return t("Every row should have its own, but some stand in several rows.");
    case "strays":
      return t("They look different from everything else in this column. Only you can tell what they should be.");
    case "lost":
      return t("These letters were already lost when the file was saved. Only the original still has them.");
    default:
      return "";
  }
}

/** The tool to look closer with. */
export const toolOf = (finding: Finding): ToolKind | null => {
  const { job } = finding;
  return !job || job.kind === "blankRows" || job.kind === "blankColumns" ? null : (job.kind as ToolKind);
};
