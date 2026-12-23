"use client";
/** What can be done with the open file, and what is on screen while it is done. The parts of the page get it as `desk`. */
import { type RefObject, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { faultText, tellCut } from "@/components/faults";
import { readingNotes } from "@/components/reading-notes";
import { countText, ruleText, stepLooks } from "@/components/steps/words";
import { clip, endingFor, type ExportOptions, exportDefaults, fromClipboard, type Made, typeFor } from "@/engine/export";
import type { Finding } from "@/engine/findings";
import type { Programme } from "@/engine/programme";
import { endingOf, isBook } from "@/engine/read";
import type { CellEdit, Job, Step } from "@/engine/steps";
import type { Column } from "@/engine/table";
import { locale, plural, t } from "@/i18n";
import { copy, fileName, save, toast } from "@/kit";
import { amount, counted } from "@/lib/figures";
import { tableFrom } from "@/lib/pasted";
import { faultFrom } from "@/machine/client";
import type { Ask, Stain } from "@/machine/types";
import { widthKey } from "./kept";
import { at, type Box, boxOf, cellsIn, firstCell, fitting, type Selection, type Spot } from "./selection";
import { isReady, isTool, jobFor, kindsIn, type ToolKind } from "./tools/start-job";
import type { OpenFile } from "./use-file";
import { narrow } from "./use-media";
import { addStep, checksLast, isTouched, lastDone, namesAlong, newId, removeStep, replaceStep, sheetOf, switchStep, withSheet, type Work } from "./work";

export type Panel =
  | { kind: "programme" | "tools" | "reading" | "export" | "programmes" }
  /** A tool with its options. `change` is set when the step is in the list already. */
  | { kind: "tool"; step: Step; change: boolean }
  /** `quiet` leaves the focus in the table, where somebody has just clicked on a heading. */
  | { kind: "column"; id: string; quiet?: boolean };
export type GridHandle = {
  focus: () => void;
  reveal: (spot: Spot) => void;
  edit: () => void;
  rename: (id: string) => void;
};

/** More cells than this are not changed one by one. */
const byHand = 20_000;
const noColumns: readonly Column[] = [];
const isNarrow = () => window.matchMedia(narrow).matches;
/** The clipboard of Windows writes line ends in its own way. */
const evened = (text: string) => text.replace(/\r\n?/g, "\n");

/** What the last change was called, to say what was undone. */
function nameOfChange(before: Work, after: Work): string {
  if (before.sheet !== after.sheet) return t("Worksheet");
  const [old, now] = [sheetOf(before).steps, sheetOf(after).steps];
  const longer = old.length > now.length ? old : now;
  const other = longer === old ? now : old;
  const step = longer.find((one, place) => one !== other[place] && !other.includes(one)) ?? longer.find((one, place) => one !== other[place]);
  return step ? t(stepLooks[step.kind].name) : t("How this file is read");
}

export function useDesk(file: OpenFile, grid: RefObject<GridHandle | null>) {
  const { source, line, work, opened } = file;
  const seen = useSyncExternalStore(source.subscribe, source.look, source.look);
  const [wanted, setPanel] = useState<Panel | null>(null);
  const [search, setSearch] = useState("");
  const [onlyTouched, setOnlyTouched] = useState(false);
  const [picked, setSelection] = useState<Selection>(firstCell);
  /** The last thing that happened. For undo it is the work from before, so that the difference can be named. */
  const [note, setNote] = useState<string | { from: Work; undid: boolean }>("");
  const [making, setMaking] = useState(false);
  const [allSheets, setAllSheets] = useState(false);
  /** What was last copied here. */
  const copied = useRef("");

  const { sheet } = work;
  const { reading, steps } = sheetOf(work);
  const { shown, report } = seen;
  const known = (id: string) => !shown || shown.columns.some((column) => column.id === id);
  // Undo can take away the very thing a panel is about.
  const alive = wanted && (wanted.kind === "tool" ? !wanted.change || steps.some(({ id }) => id === wanted.step.id) : wanted.kind !== "column" || known(wanted.id));
  const panel = alive ? wanted : null;
  const tool = panel?.kind === "tool" ? panel : null;
  const place = tool?.change ? steps.findIndex(({ id }) => id === tool.step.id) : steps.length;
  const trial = useMemo(() => (tool ? { step: isReady(tool.step) ? tool.step : null, at: place } : null), [tool, place]);
  const touched = onlyTouched && trial?.step != null;
  const ask = useMemo((): Ask => ({ sheet, reading, steps, trial, search, touched }), [sheet, reading, steps, trial, search, touched]);
  const token = opened?.token;
  useEffect(() => {
    if (token !== undefined) source.show(ask, token);
  }, [source, ask, token]);

  const openedColumns = shown?.opened.columns ?? noColumns;
  const along = useMemo(() => namesAlong(openedColumns, steps, shown?.columns), [openedColumns, steps, shown?.columns]);
  /** What a column is called before the step with this place in the list. */
  const nameAt = (step: number) => (id: string) => along[Math.min(step, along.length - 1)].get(id) ?? t("(missing)");
  const size = { rows: shown?.rows ?? 0, columns: shown?.columns.length ?? 0 };
  const selection = fitting(picked, size);
  const kinds = useMemo(() => kindsIn(report), [report]);
  /** The columns a tool can work on: those before its step. */
  const columns = shown?.before ?? noColumns;

  const said = typeof note === "string" ? note : note.from === work ? "" : t(note.undid ? "Undid: {action}" : "Redid: {action}", { action: nameOfChange(note.from, work) });
  const undo = () => {
    if (!line.canUndo) return;
    setNote({ from: work, undid: true });
    line.undo();
  };
  const redo = () => {
    if (!line.canRedo) return;
    setNote({ from: work, undid: false });
    line.redo();
  };
  const set = (next: (now: Work) => Work) => {
    setNote("");
    line.set(next);
  };
  const change = (next: (steps: readonly Step[]) => readonly Step[]) =>
    set((now) => {
      const old = sheetOf(now).steps;
      const made = next(old);
      return made === old ? now : withSheet(now, { steps: made });
    });
  /** Says what was done. On a phone the list of steps is out of sight, so there it needs a message with a way back. */
  const tell = (text: string, more = "") => {
    setNote(more ? `${text}, ${more}` : text);
    if (isNarrow()) toast.success(text, { id: "done", description: more, action: { label: t("Undo"), onClick: line.undo } });
  };
  const add = (job: Job, more = "") => {
    change((now) => addStep(now, { id: newId(), ...job }));
    tell(t(stepLooks[job.kind].name), more);
  };

  const openTool = (kind: ToolKind, column: string | null = null) => {
    const job = jobFor(kind, { columns: tool ? (report?.columns ?? columns) : columns, report, language: locale() }, column);
    setOnlyTouched(false);
    setPanel({ kind: "tool", step: { id: newId(), ...job }, change: false });
  };
  const changeStep = (step: Step) => {
    if (!isTool(step.kind)) return;
    setOnlyTouched(false);
    // A step that is changed is wanted, so it is switched on again.
    setPanel({ kind: "tool", step: { ...step, off: undefined }, change: true });
  };
  /** Opens a tool with everything filled in. */
  const openWith = (job: Job) => {
    if (!isTool(job.kind)) return;
    setOnlyTouched(false);
    setPanel({ kind: "tool", step: { id: newId(), ...job }, change: false });
  };
  /** Changes the options of the open tool. An answer that comes in later gives a function, so that it changes what is there by then. */
  const setJob = (job: Job | ((now: Job) => Job)) => setPanel((now) => (now?.kind === "tool" ? { ...now, step: { id: now.step.id, ...(typeof job === "function" ? job(now.step) : job) } } : now));
  /** What the tool does to the table, or null while that is not known yet. */
  const effect = tool && seen.ask?.trial?.step === tool.step ? (shown?.trial ?? null) : null;
  /** The search pattern of the tool does not come to an end on this table. */
  const tooSlow = tool !== null && seen.slow.includes(tool.step);
  const closePanel = () => {
    setPanel(null);
    setOnlyTouched(false);
  };
  const applyTool = () => {
    if (!tool || !isReady(tool.step) || tooSlow) return;
    change((now) => (tool.change ? replaceStep(now, tool.step) : addStep(now, tool.step)));
    tell(t(stepLooks[tool.step.kind].name), !effect ? "" : tool.step.kind === "check" ? ruleText(effect.unread) : countText(effect.changed, effect.unit));
    closePanel();
  };

  // A step that never comes to an end is switched off. Its switch says so, now and after a reload.
  const switchOff = useEffectEvent((slow: readonly Step[]) => {
    if (!steps.some((step) => slow.includes(step))) return;
    change((now) => now.map((step) => (slow.includes(step) ? { ...step, off: true } : step)));
    toast.warning(t("“{name}” is switched off", { name: t(stepLooks.replace.name) }), { id: "slow", description: t("Its pattern takes too long on this table.") });
  });
  useEffect(() => {
    if (seen.slow.length) void Promise.resolve().then(() => switchOff(seen.slow));
  }, [seen.slow]);

  /** The findings belong to the table on screen, and not to the one before it. */
  const upToDate = report !== null && report.version === shown?.version && seen.ask?.steps === steps;
  const fix = ({ job, count, unit }: Finding) => {
    // Twice the same click before the machine has answered is meant once.
    if (job && (upToDate || JSON.stringify({ ...lastDone(steps), id: "" }) !== JSON.stringify({ id: "", ...job }))) add(job, countText(count, unit));
  };
  const isTicked = ({ id, job, ticked }: Finding) => job !== null && (file.marks.chosen.includes(id) || (ticked && !file.marks.refused.includes(id)));
  const tick = ({ id }: Finding, on: boolean) =>
    file.setMarks(({ chosen, refused }) => ({ chosen: [...chosen.filter((one) => one !== id), ...(on ? [id] : [])], refused: [...refused.filter((one) => one !== id), ...(on ? [] : [id])] }));
  const [washing, setWashing] = useState(false);
  /** The wash or the programme that is under way. A file that is asked for meanwhile waits for it, or it would come out as it was before. */
  const under = useRef<Promise<void>>(Promise.resolve());
  const wash = async () => {
    const start = steps;
    setWashing(true);
    try {
      const made = await source.machine.call("wash", { ...file.marks, kinds: null, id: newId() });
      if (!made.length) return;
      let same = false;
      // At once, for the file that waits for it.
      flushSync(() =>
        set((now) => {
          same = sheetOf(now).steps === start;
          return same ? withSheet(now, { steps: checksLast([...start, ...made]) }) : now;
        }),
      );
      // Somebody has changed the table meanwhile. It has its own stains and can be washed again.
      if (!same) return;
      tell(t("Washed"), plural(made.length, "{count} step", "{count} steps"));
      // The button that was pressed is gone now. The keyboard goes on in the clean table.
      if (!isNarrow()) grid.current?.focus();
    } finally {
      setWashing(false);
    }
  };
  /** The two tools without options. They say so when there is nothing to do. */
  const removeBlank = (kind: "blankRows" | "blankColumns") => {
    const found = report?.findings.find((finding) => finding.kind === kind);
    if (found) fix(found);
    else if (upToDate) toast.info(kind === "blankRows" ? t("No empty rows found.") : t("No empty columns found."), { id: "nothing" });
    else add({ kind });
  };
  /** A tool that is chosen from the bar starts with the selected column. Only duplicates and the list of columns are about all of them. */
  const startTool = (kind: ToolKind | "blankRows" | "blankColumns") => {
    if (kind === "blankRows" || kind === "blankColumns") return removeBlank(kind);
    const about = selection.kind === "columns" && selection.anchor.column === selection.active.column && kind !== "doubles" && kind !== "layout" ? shown?.columns[selection.active.column] : undefined;
    openTool(kind, about?.id ?? null);
  };

  const runProgramme = async (programme: Programme) => {
    const { steps: made, missing } = await source.machine.call("fit", { programme, id: newId() });
    flushSync(() => change((now) => checksLast([...now, ...made])));
    closePanel();
    tell(programme.name, plural(made.length, "{count} step", "{count} steps"));
    if (missing.length) toast.warning(t("Not found: {names}", { names: new Intl.ListFormat(locale(), { type: "unit" }).format(missing) }), { id: "missing", description: t("The steps for these columns did nothing.") });
  };

  /* The cells */

  const box = boxOf(selection, size);
  /** The table can only be changed while it is shown as it is. */
  const mayEdit = () => {
    if (!trial) return true;
    toast.info(t("Finish the tool first. The table shows what it would do."), { id: "preview" });
    return false;
  };
  const idsOf = async (from: number, to: number): Promise<readonly number[]> => {
    const ids: number[] = [];
    for (let row = from; row < to; row += 1) {
      const id = source.row(row)?.id;
      if (id === undefined) return source.machine.call("ids", { from, to });
      ids.push(id);
    }
    return ids;
  };
  const tooMany = () => toast.info(t("That is too much to change by hand. Select at most {count} cells, or use a tool.", { count: amount(byHand) }), { id: "many" });
  const editCells = (cells: readonly CellEdit[]) => {
    if (!cells.length) return;
    source.write(cells);
    change((now) => addStep(now, { id: newId(), kind: "edit", cells }));
    setNote(plural(cells.length, "{count} cell changed", "{count} cells changed"));
  };
  /** Writes one text into every selected cell. */
  const fillCells = async (value: string, area: Box | null = box) => {
    if (!area || !shown || !mayEdit()) return;
    if (cellsIn(area) > byHand) return void tooMany();
    const ids = await idsOf(area.top, area.bottom + 1);
    editCells(ids.flatMap((row) => shown.columns.slice(area.left, area.right + 1).map((column) => ({ row, column: column.id, value }))));
  };
  /** Gives the selected cells the texts again that they have in the file. */
  const putBack = async (area: Box | null = box) => {
    if (!area || !shown || !mayEdit()) return;
    if (cellsIn(area) > byHand) return void tooMany();
    const places = shown.columns.slice(area.left, area.right + 1);
    const rows = await idsOf(area.top, area.bottom + 1);
    const texts = await source.machine.call("origin", { rows, columns: places.map(({ id }) => id) });
    const cells = rows.flatMap((row, down) =>
      places.flatMap(({ id }, across) => {
        const value = texts[down][across];
        return value === null || value === source.row(area.top + down)?.cells[area.left + across] ? [] : [{ row, column: id, value }];
      }),
    );
    if (cells.length) editCells(cells);
    else toast.info(t("These cells say what the file says."), { id: "nothing" });
  };
  const deleteRows = async (area: Box | null = box) => {
    if (!area || !mayEdit()) return;
    const drop = await idsOf(area.top, area.bottom + 1);
    change((now) => addStep(now, { id: newId(), kind: "rows", drop }));
    tell(counted(drop.length, "Deleted {count} row.", "Deleted {count} rows."));
  };
  const dropColumns = (ids: readonly string[]) => {
    if (!mayEdit() || !shown) return;
    if (ids.length >= shown.columns.length) return void toast.info(t("Keep at least one column."), { id: "nothing" });
    add({ kind: "drop", columns: ids }, plural(ids.length, "{count} column", "{count} columns"));
  };
  const moveColumn = (id: string, to: number) => {
    if (!shown || !mayEdit() || to < 0 || to >= shown.columns.length) return;
    change((now) => addStep(now, { id: newId(), kind: "move", column: id, to }));
    setSelection(({ active }) => at(active.row, to));
    setNote(t("{name} is now column {index}", { name: nameAt(steps.length)(id), index: to + 1 }));
  };
  const renameColumn = (id: string, name: string) => {
    if (!mayEdit()) return;
    if (!name.trim()) return void toast.error(t("Column names cannot be empty."), { id: "name" });
    if (name.trim() !== nameAt(steps.length)(id)) change((now) => addStep(now, { id: newId(), kind: "rename", column: id, name: name.trim() }));
  };
  const deleteSelected = () => {
    if (selection.kind === "rows") void deleteRows();
    else if (selection.kind === "columns" && box && shown) dropColumns(shown.columns.slice(box.left, box.right + 1).map(({ id }) => id));
    else void fillCells("");
  };
  const copyCells = async (cutting = false) => {
    if (!box || !shown) return;
    const ids = shown.columns.slice(box.left, box.right + 1).map(({ id }) => id);
    const headings = selection.kind === "columns";
    const rows = Array.from({ length: Math.min(2000, box.bottom + 1 - box.top) }, (_, index) => source.row(box.top + index)?.cells.slice(box.left, box.right + 1));
    // Some browsers only allow copying at the very moment of the key press, so what is on screen is not asked for again.
    const near = !headings && rows.length === box.bottom + 1 - box.top && rows.every((row) => row !== undefined);
    const text = near ? clip(rows.flatMap((row) => (row ? [row] : []))) : await source.machine.call("copy", { from: box.top, to: box.bottom + 1, columns: ids, headings });
    copied.current = evened(text);
    const count = cellsIn(box);
    if (!(await copy(text, counted(count, "Copied {count} cell", "Copied {count} cells"))) || !cutting) return;
    void fillCells("");
  };
  const pasteText = async (text: string) => {
    const table = evened(text) === copied.current ? null : tableFrom(text);
    // Nobody pastes a table into an untouched sample to mend the sample.
    if (table && opened?.sample && !isTouched(work)) return file.openTable(table);
    if (!box || !shown || !mayEdit()) return;
    const block = fromClipboard(text);
    if (block.length === 1 && block[0].length === 1) return fillCells(block[0][0]);
    const wide = block.reduce((most, row) => Math.max(most, row.length), 0);
    if (block.length * wide > byHand) return void tooMany();
    const ids = await idsOf(box.top, Math.min(shown.rows, box.top + block.length));
    const places = shown.columns.slice(box.left, box.left + wide);
    editCells(ids.flatMap((row, down) => places.map(({ id }, across) => ({ row, column: id, value: block[down][across] ?? "" }))));
    setSelection({ kind: "cells", anchor: { row: box.top, column: box.left }, active: { row: box.top + ids.length - 1, column: box.left + places.length - 1 } });
    if (ids.length < block.length || places.length < wide)
      toast.info(t("The part that would have been outside the table was left out."), { id: "outside", ...(table && { action: { label: t("Open it as a table of its own"), onClick: () => file.openTable(table) } }) });
  };
  const seek = async (stain: Stain, column: string | null) => {
    const hit = await source.machine.call("seek", { stain, column, after: selection.active.row });
    if (!hit) return;
    setSelection(at(hit.row, hit.column));
    grid.current?.reveal(hit);
  };

  /* The file that comes out */

  const book = opened ? isBook(opened.file.name) : false;
  const separator = shown?.found.separator;
  const options: ExportOptions = {
    ...exportDefaults,
    kind: book ? "xlsx" : "csv",
    ...((separator === ";" || separator === "\t" || separator === "|") && { separator }),
    ...file.options,
  };
  const base = opened ? opened.file.name.slice(0, opened.file.name.length - endingOf(opened.file.name).length) : "";
  /** A file that was cleaned here before does not get the word a second time. */
  const title = file.title || (base.endsWith(t("{name}-cleaned", { name: "" })) ? base : t("{name}-cleaned", { name: base }));
  const cleanName = fileName(title, endingFor(options), base);
  const stepsOf = (name: string) => {
    const { reading: how, steps: list } = sheetOf(work, name);
    return { sheet: name, reading: how, steps: list.map((step) => source.pack(step)) };
  };
  const make = async (): Promise<Blob> => {
    const names = options.kind === "xlsx" && allSheets && opened ? opened.sheets : [sheet];
    const { file: made, cut } = await source.machine.call("export", { sheets: names.map(stepsOf), options, name: base });
    tellCut(cut);
    return made;
  };
  /** Everything the steps have done to this sheet, one line for each cell, row or column. */
  const listChanges = async (): Promise<Made> =>
    source.machine.call("changes", {
      ...stepsOf(sheet),
      names: steps.map(({ kind }) => t(stepLooks[kind].name)),
      headings: [t("Step"), t("Row"), t("Column"), t("Before"), t("After")],
      read: { name: t("How this file is read"), notes: shown ? readingNotes(shown.found, reading) : [] },
      options: { ...options, kind: "csv", mark: true },
      name: base,
    });
  /** With the steps as they are now, also when somebody asked for the file while a wash was under way. */
  const latest = useRef({ make, listChanges });
  useEffect(() => {
    latest.current = { make, listChanges };
  });
  const makeFile = async () => {
    await under.current;
    return [new File([await latest.current.make()], cleanName, { type: typeFor(options.kind) })];
  };
  const downloadAs = async (name: string, produce: () => Promise<Blob>) => {
    if (!shown || making) return;
    setMaking(true);
    try {
      await under.current;
      save(await produce(), name);
    } catch (error) {
      const fault = faultFrom(error);
      toast.error(t("The file could not be made."), { id: "save", description: fault.problem === "tooLarge" ? faultText(fault) : t("There may be too little memory. Close other tabs and try again.") });
    } finally {
      setMaking(false);
    }
  };
  const copyTable = async () => {
    if (!shown) return;
    const text = await source.machine.call("copy", { from: 0, to: shown.rows, columns: shown.columns.map(({ id }) => id), headings: true });
    copied.current = evened(text);
    await copy(text, t("Copied the table. Paste it into a spreadsheet."));
  };

  const outcomes = new Map(seen.ask?.steps.map(({ id }, index) => [id, shown?.outcomes[index] ?? null]));
  return {
    file,
    source,
    focusGrid: () => grid.current?.focus(),
    editCell: () => grid.current?.edit(),
    renameHere: (id: string) => grid.current?.rename(id),
    seen,
    shown,
    report,
    columns,
    kinds,
    steps,
    reading,
    size,
    nameAt,
    /** A step also counts as switched off when its search pattern did not come to an end. */
    isOff: (step: Step) => Boolean(step.off) || seen.slow.includes(step),
    /** What a step did, null when it is switched off, and undefined while that is not known yet. */
    outcomeOf: (id: string) => outcomes.get(id),
    widthOf: (id: string) => Math.max(file.widths[widthKey(sheet, id)] ?? seen.widths.get(id) ?? 160, seen.spread.get(id) ?? 0),
    /** Null gives the column the width it needs. */
    setWidth: (id: string, width: number | null) => {
      const mine = widthKey(sheet, id);
      file.setWidths((all) => (width === null ? Object.fromEntries(Object.entries(all).filter(([key]) => key !== mine)) : { ...all, [mine]: Math.round(width) }));
    },

    panel,
    show: (next: Panel | null) => (next ? setPanel(next) : closePanel()),
    trial,
    at: place,
    effect,
    tooSlow,
    openTool,
    startTool,
    changeStep,
    openWith,
    setJob,
    applyTool,
    search,
    setSearch,
    touched: onlyTouched,
    setTouched: setOnlyTouched,
    said,

    add,
    fix,
    isTicked,
    tick,
    wash: () => {
      under.current = wash().catch(() => {});
    },
    washing,
    runProgramme: (programme: Programme) => {
      under.current = runProgramme(programme).catch(() => {});
    },
    /** One that did not come to an end is tried once more: a copy of it is not known as slow. */
    toggle: (id: string) => change((now) => (now.some((step) => step.id === id && !step.off && seen.slow.includes(step)) ? now.map((step) => (step.id === id ? { ...step } : step)) : switchStep(now, id))),
    remove: (id: string) => change((now) => removeStep(now, id)),
    restore: () => {
      set((now) => withSheet(now, { steps: [] }));
      tell(t("Restored the original data"));
    },
    openSheet: (name: string) => {
      setSelection(firstCell);
      setPanel(null);
      setSearch("");
      set((now) => ({ ...now, sheet: name }));
    },
    read: (how: Partial<typeof reading>) => set((now) => withSheet(now, { reading: { ...sheetOf(now).reading, ...how } })),
    readAgain: () => set((now) => withSheet(now, { reading: {} })),
    undo,
    redo,
    canUndo: line.canUndo,
    canRedo: line.canRedo,

    selection,
    select: setSelection,
    box,
    mayEdit,
    editCells: (cells: readonly CellEdit[]) => {
      if (mayEdit()) editCells(cells);
    },
    fillCells: (value: string, area?: Box) => void fillCells(value, area),
    putBack: (area?: Box) => void putBack(area),
    deleteRows: (area?: Box) => void deleteRows(area),
    deleteSelected,
    dropColumns,
    moveColumn,
    renameColumn,
    copyCells: () => void copyCells(),
    cutCells: () => void copyCells(true),
    pasteText: (text: string) => void pasteText(text),
    seek: (stain: Stain, column: string | null) => void seek(stain, column),

    options,
    title,
    allSheets,
    setAllSheets,
    cleanName,
    making,
    download: () => void downloadAs(cleanName, () => latest.current.make()),
    /** Saves a list of what the steps have changed. */
    saveChanges: () => void downloadAs(fileName(t("{name}-changes", { name: base }), endingFor({ ...options, kind: "csv" }), base), async () => (await latest.current.listChanges()).file),
    copyTable: () => void copyTable(),
    makeFile,
  };
}
export type Desk = ReturnType<typeof useDesk>;
