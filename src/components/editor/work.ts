/** The work on a file: how each of its sheets is read, and what has been done to it. */
import { mendLetters } from "@/engine/letters";
import type { Reading } from "@/engine/read";
import type { Step } from "@/engine/steps";
import type { Column } from "@/engine/table";

export type SheetWork = { readonly reading: Reading; readonly steps: readonly Step[] };
export type Work = { readonly sheet: string; readonly sheets: Readonly<Partial<Record<string, SheetWork>>> };

const untouched: SheetWork = { reading: {}, steps: [] };
export const startWork = (sheet = ""): Work => ({ sheet, sheets: {} });
export const sheetOf = (work: Work, sheet = work.sheet): SheetWork => work.sheets[sheet] ?? untouched;
/** The same work with something else on the sheet that is open. */
export const withSheet = (work: Work, change: Partial<SheetWork>): Work => ({ ...work, sheets: { ...work.sheets, [work.sheet]: { ...sheetOf(work), ...change } } });
export const isTouched = (work: Work): boolean => Object.values(work.sheets).some((sheet) => sheet && (sheet.steps.length > 0 || Object.keys(sheet.reading).length > 0));

/** Names a step. The name also marks the columns the step makes, so it has to be new. */
export const newId = (): string => crypto.randomUUID().slice(0, 8);

const isCheck = ({ kind }: Step): boolean => kind === "check";
/** Checks are about the finished table, so they stay behind all steps that change it. */
export const checksLast = (steps: readonly Step[]): readonly Step[] => [...steps.filter((step) => !isCheck(step)), ...steps.filter(isCheck)];
/** The last step that changes something, or undefined. */
export const lastDone = (steps: readonly Step[]): Step | undefined => steps.filter((step) => !isCheck(step)).at(-1);

/**
 * Adds a step at the end. Small changes by hand that follow each other become one step:
 * twenty corrected cells are one line in the list, not twenty.
 */
export function addStep(steps: readonly Step[], step: Step): readonly Step[] {
  const last = isCheck(step) ? undefined : lastDone(steps);
  const joined = last && !last.off ? join(last, step) : null;
  return joined ? replaceStep(steps, joined) : checksLast([...steps, step]);
}
function join(last: Step, step: Step): Step | null {
  if (last.kind === "edit" && step.kind === "edit") {
    const cells = new Map([...last.cells, ...step.cells].map((cell) => [`${cell.row} ${cell.column}`, cell]));
    return { ...last, cells: [...cells.values()] };
  }
  if (last.kind === "rows" && step.kind === "rows") return { ...last, drop: [...new Set([...last.drop, ...step.drop])] };
  if (last.kind === "drop" && step.kind === "drop") return { ...last, columns: [...new Set([...last.columns, ...step.columns])] };
  if (last.kind === "rename" && step.kind === "rename" && last.column === step.column) return { ...last, name: step.name };
  if (last.kind === "move" && step.kind === "move" && last.column === step.column) return { ...last, to: step.to };
  return null;
}

export const replaceStep = (steps: readonly Step[], step: Step): readonly Step[] => steps.map((one) => (one.id === step.id ? step : one));
export const removeStep = (steps: readonly Step[], id: string): readonly Step[] => steps.filter((one) => one.id !== id);
export const switchStep = (steps: readonly Step[], id: string): readonly Step[] =>
  steps.map((one) => {
    if (one.id !== id) return one;
    const { off, ...rest } = one;
    return off ? rest : { ...rest, off: true };
  });

type Names = ReadonlyMap<string, string>;
/**
 * What the columns are called before each step, and at the end. A step may talk of columns that are gone by now.
 * `shown` are the columns that came out: whether a heading was garbled sometimes only shows in the cells below it.
 */
export function namesAlong(opened: readonly Column[], steps: readonly Step[], shown: readonly Column[] = []): Names[] {
  let names: Names = new Map(opened.map(({ id, name }) => [id, name]));
  const last: Names = new Map(shown.map(({ id, name }) => [id, name]));
  const all = [names];
  for (const step of steps) {
    const changes = step.off ? [] : namesFrom(step, names, last);
    if (changes.length) names = new Map([...names, ...changes]);
    all.push(names);
  }
  return all;
}
function namesFrom(step: Step, names: Names, last: Names): (readonly [string, string])[] {
  switch (step.kind) {
    case "letters":
      return [...names].filter(([id]) => step.columns === "all" || step.columns.includes(id)).map(([id, name]) => [id, mendLetters(name, last.get(id) === mendLetters(name, true))]);
    case "rename":
      return step.name.trim() ? [[step.column, step.name.trim()]] : [];
    case "layout":
      return step.columns.map(({ id, name }) => [id, name.trim() || (names.get(id) ?? "")]);
    case "split":
      return step.names.map((name, index) => [`${step.id}.${index}`, name]);
    case "join":
      return [[`${step.id}.0`, step.name]];
    case "lookup":
      return step.table.columns.map(({ name }, index) => [`${step.id}.${index}`, name]);
    default:
      return [];
  }
}
