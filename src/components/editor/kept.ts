/** What the editor keeps in the browser's storage, and how it is checked when it comes back. */
import type { ExportOptions } from "@/engine/export";
import { readSteps } from "@/engine/programme";
import { encodings, type Reading, separators } from "@/engine/read";
import { isSample, type SampleId } from "@/engine/sample";
import type { SheetWork, Work } from "./work";

export const widthKey = (sheet: string, column: string): string => `${sheet}\n${column}`;
/** Widths that somebody has chosen, by `widthKey`. */
export type Widths = Readonly<Partial<Record<string, number>>>;
/** Goes up when the same file is read in another way than before. */
export const readsNow = 2;
/** Ticks in the list of findings that differ from the suggestion. */
export type Marks = { readonly chosen: readonly string[]; readonly refused: readonly string[] };
export type Kept = {
  /** How this version reads files. Work without it comes from the first one. */
  reads: typeof readsNow;
  name: string;
  size: number;
  /** The language the page had: it helped to find out how the text was saved. */
  language: string;
  /** A sample needs no copy of its file. */
  sample: SampleId | null;
  work: Work;
  widths: Widths;
  marks: Marks;
  /** What was chosen for the download. The rest follows from the opened file. */
  options: Partial<ExportOptions>;
  /** The name for the clean file, or empty for the usual one. */
  title: string;
};

type Bag = Partial<Record<string, unknown>>;
const isBag = (value: unknown): value is Bag => typeof value === "object" && value !== null && !Array.isArray(value);
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

function readReading(value: unknown): Reading {
  if (!isBag(value)) return {};
  const { encoding, separator, cuts, heading, old } = value;
  const isPlace = (place: unknown, most: number): place is number => typeof place === "number" && Number.isInteger(place) && place >= 0 && place <= most;
  return {
    ...(encodings.some(({ id }) => id === encoding) && { encoding: String(encoding) }),
    ...((separators as readonly unknown[]).includes(separator) && { separator: String(separator) }),
    ...(Array.isArray(cuts) && cuts[0] === 0 && cuts.every((place, index) => isPlace(place, 10_000) && (index === 0 || place > cuts[index - 1])) && { cuts }),
    ...(isPlace(heading, 1000) && { heading }),
    ...(old === true && { old }),
  };
}

function readOptions(value: unknown): Partial<ExportOptions> {
  const { kind, separator, mark, numbers }: Bag = isBag(value) ? value : {};
  const kinds = ["csv", "xlsx", "json"] as const;
  const signs = [",", ";", "\t", "|"] as const;
  return {
    ...(kinds.some((one) => one === kind) && { kind: kinds.find((one) => one === kind) }),
    ...(signs.some((one) => one === separator) && { separator: signs.find((one) => one === separator) }),
    ...(typeof mark === "boolean" && { mark }),
    ...(typeof numbers === "boolean" && { numbers }),
  };
}

function readWork(value: unknown, old: boolean): Work | null {
  if (!isBag(value) || typeof value.sheet !== "string" || !isBag(value.sheets)) return null;
  const sheets: Record<string, SheetWork> = {};
  for (const [name, sheet] of Object.entries(value.sheets)) {
    const steps = isBag(sheet) ? readSteps(sheet.steps) : null;
    if (!steps || !isBag(sheet)) return null;
    // Steps count the rows of the file and compare its texts, so it has to be read as it was when they were made.
    sheets[name] = { reading: { ...readReading(sheet.reading), ...(old && steps.length > 0 && { old }) }, steps };
  }
  return { sheet: value.sheet, sheets };
}

/** The work from last time, or null when it is not what this version writes. */
export function readKept(value: unknown): Kept | null {
  if (!isBag(value) || typeof value.name !== "string" || typeof value.size !== "number") return null;
  const work = readWork(value.work, value.reads !== readsNow);
  if (!work) return null;
  const marks = isBag(value.marks) ? value.marks : {};
  return {
    reads: readsNow,
    name: value.name,
    size: value.size,
    language: typeof value.language === "string" ? value.language : "en",
    sample: typeof value.sample === "string" && isSample(value.sample) ? value.sample : null,
    work,
    widths: isBag(value.widths) ? Object.fromEntries(Object.entries(value.widths).flatMap(([key, width]) => (typeof width === "number" && width > 0 ? [[key, width]] : []))) : {},
    marks: { chosen: texts(marks.chosen), refused: texts(marks.refused) },
    options: readOptions(value.options),
    title: typeof value.title === "string" ? value.title.slice(0, 200) : "",
  };
}
