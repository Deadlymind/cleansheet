"use client";
import { ChevronDown, Download, FilePlus2, FileX, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { faultText, tellCut, tooLargeText } from "@/components/faults";
import { Peg } from "@/components/line-parts";
import { readingNotes } from "@/components/reading-notes";
import { SmallCloth } from "@/components/small-cloth";
import { describe, ruleNames, sheetText, stepLooks } from "@/components/steps/words";
import { CareSymbol } from "@/components/symbols";
import { endingFor, exportDefaults, type ExportOptions, fitsBook, type Made } from "@/engine/export";
import { openProgramme, type Programme } from "@/engine/programme";
import { acceptedFiles, isBook } from "@/engine/read";
import { branchFiles } from "@/engine/sample";
import type { StepKind } from "@/engine/steps";
import { cornerOf } from "@/engine/table";
import { locale, t } from "@/i18n";
import { fileName, save, toast, useCommands, useDraft, useIntake } from "@/kit";
import { amount, counted } from "@/lib/figures";
import { collect } from "@/lib/hand-over";
import { useNotKept } from "@/lib/not-kept";
import { usePastedTable } from "@/lib/pasted";
import { keepProgramme, onProgrammes, savedProgrammes } from "@/lib/programmes";
import { suggestForSociety } from "@/lib/society";
import { faultFrom, MachineClient } from "@/machine/client";
import type { Washed } from "@/machine/types";
import { useLocale } from "@/use-locale";
import { cellsCleaned, type Item, type Own, Queue, sumUp } from "./queue";

const basic = "basic";
const sampleId = "monthly";
/** The steps of the basic wash. It takes only those of them that a file needs. */
const basicSteps = ["letters", "spaces", "fillers", "blankRows", "blankColumns", "phones", "dates", "numbers", "merge", "doubles"] as const;
const isProgrammeFile = (file: File) => /\.json$/i.test(file.name);
const inOneLine = (parts: readonly string[]): string => new Intl.ListFormat(locale(), { type: "unit" }).format(parts);
/** `options` holds what somebody has chosen. The rest follows from the files. */
type Kept = { files: readonly Own[]; choice: string; options: Partial<ExportOptions>; together: boolean; source: boolean };
/** Larger loads are not written to the device's storage. */
const keptMost = 60 * 1024 * 1024;

/** The programme that the address asks for. The editor links to this page with one. */
const asked = () => new URLSearchParams(window.location.search).get("programme");

function make() {
  const machine = new MachineClient();
  const samples = branchFiles().map(({ name, table, text }) => ({ file: new File([text], name, { type: "text/csv" }), corner: cornerOf(table) }));
  return { machine, queue: new Queue(machine, () => ({ language: locale(), columnName: t("Column {index}") }), samples) };
}

export function ManyFiles() {
  useLocale();
  const id = useId();
  const [{ machine, queue }] = useState(make);
  const items = useSyncExternalStore(queue.subscribe, queue.look, queue.look);
  const own = useSyncExternalStore(queue.subscribe, queue.files, queue.files);
  const [saved, setSaved] = useState<readonly Programme[] | null>(null);
  const [monthly, setMonthly] = useState<Programme | null>(null);
  const [choice, setChoice] = useState(sampleId);
  const [chosen, setOptions] = useState<Partial<ExportOptions>>({});
  const [together, setTogether] = useState(false);
  const [source, setSource] = useState(true);
  const [making, setMaking] = useState(false);
  const [unfolded, setUnfolded] = useState(false);

  const samples = items.length > 0 && items.every(({ sample }) => sample);
  // Workbooks come out as workbooks until somebody chooses something else.
  const books = own.length > 0 && own.every(({ file }) => isBook(file.name));
  const options: ExportOptions = { ...exportDefaults, kind: books ? "xlsx" : exportDefaults.kind, ...chosen };
  const sums = sumUp(items);
  const busy = items.some(({ state }) => state === "waiting" || state === "washing");
  const programme = choice === basic ? null : choice === sampleId ? monthly : (saved?.find((one) => one.id === choice) ?? null);

  const add = (files: readonly File[]) => {
    // The sample programme knows the samples only.
    if (choice === sampleId) setChoice(basic);
    queue.add(files);
  };
  const take = async (files: readonly File[]) => {
    const tables = files.filter((file) => !isProgrammeFile(file));
    for (const file of files.filter(isProgrammeFile)) {
      const read = openProgramme(await file.text());
      if (!read) {
        toast.error(t("{name} is not a CleanSheet programme.", { name: file.name }));
        continue;
      }
      await keepProgramme(read).catch(() => undefined);
      setSaved((list) => [read, ...(list ?? []).filter((one) => one.id !== read.id)]);
      setChoice(read.id);
    }
    if (tables.length) add(tables);
  };
  const intake = useIntake({ accept: `${acceptedFiles},.json`, multiple: true, dropText: t("Drop to hang them on the line"), onFiles: (files) => void take(files) });

  usePastedTable((table) => add([table]));

  const work = useMemo((): Kept | null => (own.length && own.reduce((sum, { file }) => sum + file.size, 0) <= keptMost ? { files: own, choice, options: chosen, together, source } : null), [own, choice, chosen, together, source]);
  const restored = useRef(false);
  const draft = useDraft<Kept>("batch", work, (kept) => {
    if (!Array.isArray(kept.files)) return;
    // The second time this is the work of another tab, which somebody wants to see here.
    if (restored.current) queue.clear();
    restored.current = true;
    if (queue.files().length) return;
    setOptions({ ...kept.options });
    setTogether(Boolean(kept.together));
    setSource(Boolean(kept.source));
    setChoice(asked() ?? (kept.choice === sampleId ? basic : kept.choice));
    queue.add(kept.files.filter(({ file }) => file instanceof File));
  });
  // The files are stored together with the choices, a moment after a change.
  useNotKept(own.length > 0 && (draft.refused || draft.pending || !work));
  const line = useRef<HTMLUListElement>(null);
  const adding = useRef<HTMLButtonElement>(null);
  /** Takes tables off the line. The button that was pressed goes with them, so the keyboard goes on at what hangs there now. */
  const remove = (gone: readonly Item[], place = 0) => {
    const back = queue.remove(gone.map((item) => item.id));
    if (!queue.files().length) void draft.forget();
    requestAnimationFrame(() => {
      const places = line.current?.querySelectorAll<HTMLElement>(".hanging-off, .hanging-free");
      (places?.[Math.min(place, places.length - 1)] ?? adding.current)?.focus();
    });
    return back;
  };
  const say = (text: string, back: () => void) => toast(text, { id: "line", action: { label: t("Undo"), onClick: back } });
  const clear = () => say(t("Cleared the line"), remove(items));
  /** Workbooks that are made alike have a worksheet of the same name each. One word takes all of them off. */
  const takeOff = (item: Item) => {
    const { file, sheet } = item;
    const place = items.indexOf(item);
    const back = remove([item], place);
    const text = t("Took “{name}” off the line", { name: sheet || file.name });
    const alike = sheet ? items.filter((other) => other.sheet === sheet && other.book !== item.book) : [];
    if (!alike.length) return say(text, back);
    const others = () => {
      const more = remove(alike, place);
      say(text, () => {
        more();
        back();
      });
    };
    toast.info(text, { id: "line", description: counted(alike.length, "{count} more file has a worksheet of this name.", "{count} more files have a worksheet of this name."), action: { label: t("Take them off too"), onClick: others } });
  };

  useEffect(() => {
    let current = true;
    let wanted = asked();
    const look = () =>
      void savedProgrammes().then((list) => {
        if (!current) return;
        setSaved(list);
        if (wanted && list.some(({ id }) => id === wanted)) {
          setChoice(wanted);
          // The samples have nothing to do with a programme that somebody made.
          if (!queue.files().length) queue.clear();
        }
        wanted = null;
      });
    look();
    const stop = onProgrammes(look);
    return () => {
      current = false;
      stop();
      queue.clear();
      machine.close();
    };
  }, [machine, queue]);
  // Files that another page of this app brought along come first, then the work from last time, then a sample.
  useEffect(() => {
    const brought = collect();
    if (!brought.length) return;
    queue.add(brought);
    void Promise.resolve().then(() => setChoice(basic));
  }, [queue]);
  useEffect(() => queue.use(programme), [queue, programme]);
  useEffect(() => {
    if (!draft.ready || queue.files().length) return;
    let current = true;
    suggestForSociety(machine)
      .then((suggested) => current && setMonthly(suggested.monthly))
      .catch(() => queue.go());
    return () => {
      current = false;
    };
  }, [draft.ready, machine, queue]);

  const clean = items.filter(({ state }) => state === "done");
  /** Files with cells that break a rule of the programme. */
  const broken = new Set(clean.flatMap(({ book, washed }) => (washed?.broken.length ? [book] : []))).size;
  // A workbook keeps its worksheets together. Any other file holds one table.
  const parcels = options.kind === "xlsx" ? [...new Set(clean.map(({ book }) => book))].map((book) => clean.filter((item) => item.book === book)) : clean.map((item) => [item]);
  const nameFor = ([{ file, sheet }, ...more]: readonly Item[]) => {
    const base = file.name.replace(/\.[^.]+$/, "");
    return fileName(t("{name}-cleaned", { name: sheet && !more.length ? `${base} ${sheet}` : base }), endingFor(options));
  };
  const idsOf = (tables: readonly Item[]) => tables.map((item) => item.id);
  const tooLarge = options.kind === "xlsx" && (together ? !fitsBook(sums.rows.after, 0) : clean.some(({ washed }) => washed && !fitsBook(washed.rows.after, washed.columns.after)));
  const download = async (name: string, work: () => Promise<Made>) => {
    setMaking(true);
    try {
      const { file, cut } = await work();
      save(file, name);
      tellCut(cut);
    } catch (error) {
      const fault = faultFrom(error);
      toast.error(t("The file could not be made."), { description: fault.problem === "tooLarge" ? faultText(fault) : t("There may be too little memory. Try fewer files at a time.") });
    } finally {
      setMaking(false);
    }
  };
  const downloadThese = (tables: readonly Item[]) => download(nameFor(tables), () => machine.call("take", { ids: idsOf(tables), options }));
  const downloadAll = () => {
    if (together) return download(fileName(t("All files"), endingFor(options)), () => machine.call("gather", { ids: idsOf(clean), options, source: source ? t("File") : null, name: t("All files") }));
    if (parcels.length === 1) return downloadThese(parcels[0]);
    return download(fileName(t("Clean files"), "zip"), () => machine.call("bundle", { files: parcels.map((tables) => ({ ids: idsOf(tables), name: nameFor(tables) })), options }));
  };
  const ready = clean.length > 0 && !busy && !making && !tooLarge;
  useCommands([
    { id: "add", title: t("Add files"), group: t("File"), keys: "mod+o", run: intake.pick },
    { id: "download", title: t("Download"), group: t("File"), keys: "mod+s", run: () => void downloadAll(), when: ready },
    { id: "clear", title: t("Take all files off the line"), group: t("File"), run: clear, when: items.length > 0 },
  ]);

  const nameOf = (column: string) => programme?.columns.find((one) => one.id === column)?.name ?? "";
  const kinds: readonly StepKind[] = programme ? programme.steps.map((step) => step.kind) : basicSteps;
  const kind = options.kind === "csv" ? `csv${options.separator}` : options.kind;
  return (
    <div className="batch">
      {intake.field}
      <div className="batch-words">
        <h1>Many files, one wash</h1>
        <div>
          <p>Hang up as many tables as you like. They all get the same programme, and every file tells you what came out of it.</p>
          <div className="batch-buttons">
            <button type="button" ref={adding} className={samples || !items.length ? "btn btn-main" : "btn"} onClick={intake.pick}>
              <FilePlus2 size={19} aria-hidden="true" />
              Add your files
            </button>
            {items.length > 0 && !samples ? (
              <button type="button" className="btn" onClick={clear}>
                Clear the line
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="batch-body">
        <section className="batch-label" aria-label="Wash programme">
          <h2 id={`${id}-programme`}>Wash programme</h2>
          <select aria-labelledby={`${id}-programme`} className="field" value={choice} onChange={(event) => setChoice(event.target.value)} data-user-content="">
            <option value={basic}>{t("Basic wash")}</option>
            {monthly ? <option value={sampleId}>{t("Sample: monthly sock list")}</option> : null}
            {saved?.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
          <p className="batch-note">{choice === basic ? "Every file gets the steps it needs. Currency signs come off the numbers, and what could mean two things stays as it is." : "The same steps for every file. Columns are found by their headings, wherever they stand."}</p>
          <button type="button" className="batch-fold" aria-expanded={unfolded} aria-controls={`${id}-steps`} onClick={() => setUnfolded(!unfolded)}>
            <span className="batch-symbols" aria-hidden="true">
              {kinds.map((step, index) => (
                <CareSymbol key={index} name={stepLooks[step].symbol} size={26} />
              ))}
            </span>
            <span>{unfolded ? "Hide the steps" : "Show the steps"}</span>
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          <ul id={`${id}-steps`} className="batch-steps" data-unfolded={unfolded || undefined} data-user-content="">
            {programme
              ? programme.steps.map((step) => (
                  <li key={step.id}>
                    <CareSymbol name={stepLooks[step.kind].symbol} size={28} />
                    <span>
                      {t(stepLooks[step.kind].name)} <small>{describe(step, nameOf)}</small>
                    </span>
                  </li>
                ))
              : basicSteps.map((step) => (
                  <li key={step}>
                    <CareSymbol name={stepLooks[step].symbol} size={28} />
                    <span>{t(stepLooks[step].name)}</span>
                  </li>
                ))}
          </ul>
          <p className="batch-note">
            <Link href="/editor/">Make your own programme in the editor</Link>
          </p>
        </section>

        <section className="batch-line" aria-label="Files">
          {items.length ? (
            <ul className="batch-files" ref={line}>
              {items.map((item) => (
                <Hanging key={item.id} item={item} onRemove={() => takeOff(item)} onSave={() => void downloadThese([item])} />
              ))}
              <li className="hanging">
                <span className="rope" aria-hidden="true" />
                <button type="button" className="hanging-free" onClick={intake.pick}>
                  <Peg className="peg small-peg" />
                  <Peg className="peg small-peg small-peg-far" />
                  <FilePlus2 size={26} aria-hidden="true" />
                  <span>Add files</span>
                  <small>Or drop them anywhere on this page.</small>
                </button>
              </li>
            </ul>
          ) : (
            <div className="batch-empty">
              <span className="rope" aria-hidden="true" />
              <p>The line is empty. Add files or drop them anywhere on this page.</p>
            </div>
          )}
        </section>
      </div>

      <div className="batch-out">
        <fieldset className="batch-options">
          <legend className="hidden-text">Files to download</legend>
          <label>
            <span className="hidden-text">Format</span>
            <select
              className="field"
              value={kind}
              onChange={({ target: { value } }) => setOptions(value.startsWith("csv") ? { kind: "csv", separator: value.slice(3) as ExportOptions["separator"] } : { kind: value as "xlsx" | "json" })}
            >
              <option value="csv,">CSV with commas</option>
              <option value="csv;">CSV with semicolons</option>
              <option value={"csv\t"}>TSV with tabs</option>
              <option value="xlsx">Excel workbook</option>
              <option value="json">JSON</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={together} onChange={(event) => setTogether(event.target.checked)} />
            All in one table
          </label>
          {together ? (
            <label className="check">
              <input type="checkbox" checked={source} onChange={(event) => setSource(event.target.checked)} />
              Name the file in a column
            </label>
          ) : null}
        </fieldset>
        <div className="batch-go">
          {tooLarge ? <p className="batch-long">{tooLargeText}</p> : null}
          <p role="status" data-user-content="" className="batch-sum">
            {busy ? t("{done} of {all} files washed", { done: sums.through, all: sums.files }) : sums.files ? inOneLine([t("{before} rows in, {after} out", { before: amount(sums.rows.before), after: amount(sums.rows.after) }), counted(sums.cells, "{count} cell cleaned", "{count} cells cleaned")]) : ""}
            {!busy && broken ? <strong>{counted(broken, "{count} file breaks a rule", "{count} files break a rule")}</strong> : null}
          </p>
          <button type="button" className={samples ? "btn" : "btn btn-main"} disabled={!ready} onClick={() => void downloadAll()}>
            <Download size={19} aria-hidden="true" />
            {making ? "Making the file…" : together ? "Download one table" : parcels.length === 1 ? "Download" : "Download all as ZIP"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Hanging({ item, onRemove, onSave }: { item: Item; onRemove: () => void; onSave: () => void }) {
  const { file, sheet, state, corner, washed, fault } = item;
  const name = sheet ? `${file.name}, ${sheet}` : file.name;
  const rule = ({ test, columns, count }: Washed["broken"][number]) => counted(count, "{count} cell in {columns} breaks the rule “{rule}”", "{count} cells in {columns} break the rule “{rule}”", { columns: inOneLine(columns), rule: t(ruleNames[test]) });
  return (
    <li className="hanging" data-state={state}>
      <span className="rope" aria-hidden="true" />
      <SmallCloth corner={state === "done" && washed ? washed.corner.after : corner} columns={3} clean={state === "done"}>
        {state === "failed" ? <FileX className="hanging-none" size={44} strokeWidth={1.6} /> : null}
      </SmallCloth>
      <h3 translate="no" title={name}>
        {file.name}
        {sheet ? <span>{sheetText(sheet, washed?.hidden)}</span> : null}
      </h3>
      <div className="hanging-facts" data-user-content="">
        {state === "failed" && fault ? <p className="hanging-fault">{faultText(fault)}</p> : null}
        {state === "waiting" || state === "washing" ? <p>{state === "washing" ? t("Washing…") : t("Waiting")}</p> : null}
        {state === "done" && washed ? (
          <>
            <p>{t("{before} rows in, {after} out", { before: amount(washed.rows.before), after: amount(washed.rows.after) })}</p>
            <p>{counted(cellsCleaned(washed), "{count} cell cleaned", "{count} cells cleaned")}</p>
            {washed.broken.map((one, index) => (
              <p key={index} className="hanging-broken">
                {rule(one)}
              </p>
            ))}
            {washed.missing.length ? <p className="hanging-missing">{t("Not found: {names}", { names: inOneLine(washed.missing) })}</p> : null}
            {readingNotes(washed.found).map((note) => (
              <p key={note} className="hanging-note">
                {note}
              </p>
            ))}
          </>
        ) : null}
      </div>
      <div className="hanging-buttons">
        {state === "done" ? (
          <button type="button" className="icon-button" onClick={onSave} aria-label={t("Download {name}", { name })} title={t("Download")}>
            <Download size={19} aria-hidden="true" />
          </button>
        ) : null}
        <button type="button" className="icon-button hanging-off" onClick={onRemove} aria-label={t("Take {name} off the line", { name })} title={t("Take off")}>
          <X size={19} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
