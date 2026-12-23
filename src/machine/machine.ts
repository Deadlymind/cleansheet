/**
 * The washing machine: it keeps the opened file and the table after every step, so that changing
 * a step only runs what comes after it. It knows nothing of workers and pages, and can be tested alone.
 */
import { type Done, listChanges } from "@/engine/changes";
import { type Made, toClipboard, toFile, WriteError } from "@/engine/export";
import { type ColumnReport, type Finding, type FindingKind, gather, inspectColumn, strayTest } from "@/engine/findings";
import { hasLostLetters, mendLetters } from "@/engine/letters";
import { type Profile, profileOf } from "@/engine/profile";
import { fitProgramme } from "@/engine/programme";
import { type Opened, openSource, ReadError, type Reading, readTable, type Source } from "@/engine/read";
import { closest, headingKey, similarGroups } from "@/engine/similar";
import { strayOnly, trimSpaces } from "@/engine/spaces";
import { evenKey, findDoubles, type Lookup, type Outcome, run, type Step } from "@/engine/steps";
import { type Cells, cornerOf, countValues, isBlank, placeOf, type Table, uniqueNames } from "@/engine/table";
import { type Entry, zip } from "@/engine/zip";
import type { Ask, Call, Calls, Doubt, Fault, Near, Report, SheetSteps, Shown, ShownColumn, ShownRow, Slot, Stain, Summary, Washed } from "./types";

/** The table after a step, with the steps that were tried after it. */
type Stage = { table: Table; outcome: Outcome | null; next: Map<string, Stage>; used: number };
type Ready = Opened & { stage: Stage };
type OpenFile = { source: Source; language: string; columnName: string; tables: Map<string, Promise<Ready>> };
type Looked = { id: string; name: string; profile: Profile; report: ColumnReport };
/** What is on screen: the rows to show, and where their texts come from. */
type View = {
  version: number;
  columns: ShownColumn[];
  /** For each column its texts now and before the trial. */
  sources: { now: Cells | null; was: Cells | null; stains: (value: string) => Stain | undefined }[];
  ids: readonly number[];
  /** Places in the table, or null for all of them. */
  order: readonly number[] | null;
  gone: Uint8Array | null;
  doubles: Uint8Array | null;
  /** The table as it is. Null during a trial, when the view is made of two. */
  table: Table | null;
};

export function faultOf(error: unknown): Fault {
  if (error instanceof ReadError) return { problem: error.problem, detail: error.detail };
  if (error instanceof WriteError) return { problem: error.problem, detail: "" };
  return { problem: "unexpected", detail: error instanceof Error ? error.message : String(error) };
}

/** The first of these worksheets that can be read. When none of them can, the reason for the first one is thrown. */
async function firstOf<Value>(sheets: readonly string[], read: (sheet: string) => Promise<Value>): Promise<{ sheet: string; value: Value }> {
  let fault: unknown;
  for (const sheet of sheets) {
    try {
      return { sheet, value: await read(sheet) };
    } catch (error) {
      fault ??= error;
    }
  }
  throw fault;
}

const summary = ({ unit, changed, doubtful, unread, missing, problem, learnt }: Outcome): Summary => ({ unit, changed, doubtful, unread, missing, problem, learnt });

/** The rounds of a wash. After each one the table is looked at again, because clean cells show more. */
const rounds: readonly (readonly FindingKind[])[] = [["letters", "spaces", "breaks", "fillers", "blankRows", "blankColumns"], ["phones", "dates", "numbers", "emails", "case"], ["similar"], ["doubles", "sameKey"]];
/** Rows that go change what most of a column looks like, so the rounds may start again. */
const passes = 3;

export class Machine {
  private files = new Map<Slot, OpenFile>();
  /** Counts the files that were asked for, so that a slow one does not take the place of the next. */
  private turns = new Map<Slot, number>();
  private lookups = new Map<string, Lookup>();
  private looked = new WeakMap<Cells, Looked>();
  private view: View | null = null;
  /** The table after all steps, without a trial. */
  private table: Table | null = null;
  /** Where the steps on screen begin, to find the table before any one of them again. */
  private line: { first: Stage; steps: readonly Step[] } | null = null;
  private spelled = new Map<string, ReadonlySet<string>>();
  /** Clean tables of a batch, by the id the page gave them. The sheet is only named when its workbook has more than one. */
  private kept = new Map<string, { name: string; sheet: string; table: Table }>();
  /** The workbook that a batch is busy with. Its next worksheet comes right after this one. */
  private book: { id: string; source: Source } | null = null;

  constructor(
    private readonly tell: (report: Report) => void = () => {},
    private readonly progress: (version: number, done: number) => void = () => {},
    /** Lets waiting messages in while a big table is looked at. */
    private readonly breathe: () => Promise<void> = async () => {},
    /** Counts the tables that were shown. A machine that takes the place of another starts at a later number, so that nobody mixes up their tables. */
    private version = 0,
  ) {}

  /** Answers one question of the page. */
  answer(call: Call, input: unknown): unknown {
    return (this[call] as unknown as (value: unknown) => unknown).call(this, input);
  }

  async open({ slot, name, file, language, columnName }: Calls["open"]["in"]): Promise<Calls["open"]["out"]> {
    const turn = (this.turns.get(slot) ?? 0) + 1;
    this.turns.set(slot, turn);
    const source = await openSource(name, new Uint8Array(await file.arrayBuffer()));
    const opened: OpenFile = { source, language, columnName, tables: new Map() };
    const sheets = source.kind === "book" ? source.sheets : [""];
    // The file that was open before stays until a table of the new one has been read.
    const { sheet } = await firstOf(sheets, (one) => this.read(opened, one, {}));
    if (this.turns.get(slot) === turn) this.files.set(slot, opened);
    return { sheets, hidden: source.kind === "book" ? source.hidden : [], sheet };
  }

  private read(from: Slot | OpenFile, sheet: string, reading: Reading): Promise<Ready> {
    const file = typeof from === "string" ? this.files.get(from) : from;
    if (!file) throw new Error("No file is open");
    const key = JSON.stringify([sheet, reading]);
    let opened = file.tables.get(key);
    if (!opened) {
      opened = readTable(file.source, sheet, reading, (place) => file.columnName.replace("{index}", String(place)), file.language).then((read) => ({
        ...read,
        stage: { table: read.table, outcome: null, next: new Map(), used: this.version },
      }));
      // One other reading of the file is worth keeping, for going back and forth.
      const readings = [...file.tables.keys()].filter((other) => JSON.parse(other)[0] === sheet);
      if (readings.length > 1) file.tables.delete(readings[0]);
      file.tables.set(key, opened);
      // A sheet that could not be read is tried again when somebody asks again.
      opened.catch(() => file.tables.delete(key));
    }
    return opened;
  }

  /** Runs one step after a stage, or finds the table from the last time. */
  private advance(stage: Stage, step: Step): Stage {
    const whole = this.unpack(step);
    const key = JSON.stringify(step.kind === "lookup" ? { ...step, table: [step.table.id, step.table.columns.map(({ name }) => name)] } : step);
    let next = stage.next.get(key);
    if (!next) {
      const outcome = run(stage.table, whole);
      next = { table: outcome.table, outcome, next: new Map(), used: this.version };
      stage.next.set(key, next);
    }
    next.used = this.version;
    return next;
  }

  /** Forgets tables that nobody has looked at for a while. */
  private tidy(stage: Stage): void {
    const patience = stage.table.rows.length * stage.table.columns.length > 500_000 ? 1 : 12;
    for (const [key, next] of stage.next) {
      if (next.used < this.version - patience) stage.next.delete(key);
      else this.tidy(next);
    }
  }

  /** The columns of a second table are sent once and then only named. */
  private unpack(step: Step): Step {
    if (step.kind !== "lookup") return step;
    if (step.table.keys.length) this.lookups.set(step.table.id, step.table);
    return { ...step, table: this.lookups.get(step.table.id) ?? step.table };
  }

  async show(ask: Ask): Promise<Shown | null> {
    this.version += 1;
    const version = this.version;
    const { table: opened, found, lines, stage: first } = await this.read("main", ask.sheet, ask.reading);
    if (version !== this.version) return null;
    let stage = first;
    const outcomes: (Summary | null)[] = [];
    let before = first;
    ask.steps.forEach((step, index) => {
      if (ask.trial?.at === index) before = stage;
      if (step.off) outcomes.push(null);
      else {
        stage = this.advance(stage, step);
        outcomes.push(stage.outcome && summary(stage.outcome));
      }
    });
    if (ask.trial && ask.trial.at >= ask.steps.length) before = stage;
    else if (!ask.trial) before = stage;
    const after = ask.trial?.step ? this.advance(before, ask.trial.step) : null;
    this.tidy(first);
    this.table = stage.table;
    this.line = { first, steps: ask.steps };
    this.view = after?.outcome ? this.compare(version, before.table, after.outcome, ask) : this.plain(version, before.table, ask.search);
    const doubts = (kind: "doubtful" | "unread"): Doubt[] =>
      [...(after?.outcome?.left ?? [])]
        .flatMap(([column, left]) => [...left[kind]].map(([value, count]) => ({ column, value, count, ...(kind === "doubtful" && left.days?.has(value) && { days: left.days.get(value) }) })))
        .sort((a, b) => b.count - a.count)
        .slice(0, 60);
    return {
      version,
      columns: this.view.columns,
      rows: (this.view.order ?? this.view.ids).length,
      before: before.table.columns,
      size: { rows: stage.table.rows.length, columns: stage.table.columns.length },
      opened: { rows: opened.rows.length, columns: opened.columns },
      outcomes,
      trial: after?.outcome ? { ...summary(after.outcome), size: { before: before.table.rows.length, after: after.table.rows.length }, doubts: doubts("doubtful"), unreadable: doubts("unread") } : null,
      found,
      lines,
    };
  }

  /** The table as it is, with stains where something is wrong. */
  private plain(version: number, table: Table, search: string): View {
    return {
      version,
      columns: [...table.columns],
      sources: table.cells.map((now, place) => ({ now, was: null, stains: this.stainer(table, place) })),
      ids: table.rows,
      order: search ? this.matching(table.cells, search) : null,
      gone: null,
      doubles: null,
      table,
    };
  }

  private stainer(table: Table, place: number): (value: string) => Stain | undefined {
    const looked = this.looked.get(table.cells[place]);
    const stray = looked ? strayTest(looked.profile) : null;
    const spelled = this.spelled.get(table.columns[place].id);
    const garbled = looked?.report.garbled;
    return (value) => {
      if (value === "") return undefined;
      if (hasLostLetters(value)) return "lost";
      if (mendLetters(value, garbled) !== value) return "letters";
      if (stray?.(value)) return "stray";
      if (trimSpaces(value, strayOnly) !== value) return "spaces";
      return spelled?.has(value) ? "spelling" : undefined;
    };
  }

  /** The table before and after a trial in one view. */
  private compare(version: number, before: Table, outcome: Outcome, { search, touched, trial }: Ask): View {
    const { table: after, gone, left } = outcome;
    /** A check changes nothing. What it is about are the cells that break its rule. */
    const checks = trial?.step?.kind === "check";
    const rowsStay = !gone && !outcome.moved;
    const base = gone ? before : after;
    const columns: ShownColumn[] = [];
    const sources: View["sources"] = [];
    const none = () => undefined;
    after.columns.forEach((column, place) => {
      const old = placeOf(before, column.id);
      const alone = left?.get(column.id);
      columns.push({ ...column, ...(old < 0 ? { state: "fresh" as const } : before.columns[old].name !== column.name && { was: before.columns[old].name }) });
      sources.push({
        now: base === before && old >= 0 ? before.cells[old] : after.cells[place],
        was: rowsStay && old >= 0 && before.cells[old] !== after.cells[place] ? before.cells[old] : null,
        stains: alone ? (value) => (alone.doubtful.has(value) ? "doubtful" : alone.unread.has(value) ? (checks ? "broken" : "unread") : undefined) : none,
      });
    });
    // Columns that go stay on screen, next to the neighbour they had.
    before.columns.forEach((column, old) => {
      if (placeOf(after, column.id) >= 0) return;
      const neighbour = old ? columns.findIndex(({ id }) => id === before.columns[old - 1].id) : -1;
      columns.splice(neighbour + 1, 0, { ...column, state: "gone" });
      sources.splice(neighbour + 1, 0, { now: null, was: before.cells[old], stains: none });
    });
    let order: number[] | null = null;
    if (touched) {
      const changed = sources.filter(({ now, was }) => now && was);
      const open = sources.flatMap(({ now }, place) => {
        const values = left?.get(columns[place].id)?.[checks ? "unread" : "doubtful"];
        return now && values?.size ? [{ now, values }] : [];
      });
      order = base.rows.flatMap((_, row) => ((gone ? gone[row] : outcome.moved || changed.some(({ now, was }) => now?.[row] !== was?.[row]) || open.some(({ now, values }) => values.has(now[row]))) ? [row] : []));
    }
    if (search) {
      const matches = this.matching(base.cells, search);
      const wanted = order && new Set(order);
      order = wanted ? matches.filter((row) => wanted.has(row)) : matches;
    }
    return { version, columns, sources, ids: base.rows, order, gone: gone ?? null, doubles: null, table: null };
  }

  private matching(cells: readonly Cells[], search: string): number[] {
    const wanted = search.toLowerCase();
    const rows: number[] = [];
    const size = cells[0]?.length ?? 0;
    for (let row = 0; row < size; row += 1) if (cells.some((column) => column[row] !== "" && column[row].toLowerCase().includes(wanted))) rows.push(row);
    return rows;
  }

  origin({ rows, columns }: Calls["origin"]["in"]): Calls["origin"]["out"] {
    const table = this.line?.first.table;
    const cells = columns.map((id) => table?.cells[placeOf(table, id)]);
    // Rows of a file that was just read are numbered without a gap, so a row is where its number says.
    return rows.map((row) => cells.map((column) => column?.[row] ?? null));
  }

  /** The rows of the current view, or null when it has changed in the meantime. */
  rows({ version, from, to }: Calls["rows"]["in"]): readonly ShownRow[] | null {
    const view = this.view;
    if (!view || view.version !== version) return null;
    const rows: ShownRow[] = [];
    const end = Math.min(to, (view.order ?? view.ids).length);
    for (let index = Math.max(0, from); index < end; index += 1) {
      const row = view.order ? view.order[index] : index;
      const was: Record<number, string> = {};
      const stains: Record<number, Stain> = {};
      const cells = view.sources.map(({ now, was: before, stains: stainOf }, place) => {
        const text = now ? now[row] : "";
        if (before && before[row] !== text) was[place] = before[row];
        const stain = stainOf(text);
        if (stain) stains[place] = stain;
        return text;
      });
      rows.push({
        id: view.ids[row],
        cells,
        ...(Object.keys(was).length > 0 && { was }),
        ...(Object.keys(stains).length > 0 && { stains }),
        ...(view.gone?.[row] ? { state: "gone" as const } : view.doubles?.[row] && { state: "double" as const }),
      });
    }
    return rows;
  }

  ids({ from, to }: Calls["ids"]["in"]): readonly number[] {
    const { order, ids } = this.shown();
    return order ? order.slice(from, to).map((row) => ids[row]) : ids.slice(from, to);
  }

  private shown(): View {
    if (!this.view) throw new Error("Nothing is shown");
    return this.view;
  }
  private current(): Table {
    if (!this.table) throw new Error("Nothing is shown");
    return this.table;
  }

  private tableAt(at: number | null): Table {
    if (at === null || !this.line) return this.current();
    let stage = this.line.first;
    for (const step of this.line.steps.slice(0, at)) if (!step.off) stage = this.advance(stage, step);
    return stage.table;
  }

  /** Looks at every column that has not been looked at before. Stops when `stale` says so. */
  private async look(table: Table, stale: () => boolean, done?: (share: number) => void): Promise<Looked[] | null> {
    const all: Looked[] = [];
    let last = performance.now();
    const pause = async () => {
      if (performance.now() - last < 16) return;
      await this.breathe();
      last = performance.now();
    };
    for (const [place, column] of table.columns.entries()) {
      const cells = table.cells[place];
      let looked = this.looked.get(cells);
      if (looked?.name !== column.name || looked.id !== column.id) {
        const counts = countValues(cells);
        await pause();
        if (stale()) return null;
        const profile = profileOf(cells, column.name, counts);
        const work = inspectColumn(column, cells, profile, counts);
        let step = work.next();
        while (!step.done) {
          await pause();
          if (stale()) return null;
          step = work.next();
        }
        looked = { id: column.id, name: column.name, profile, report: step.value };
        this.looked.set(cells, looked);
      }
      all.push(looked);
      done?.((place + 1) / table.columns.length);
      await pause();
      if (stale()) return null;
    }
    return all;
  }

  /** Looks the shown table over and tells the page what it finds. */
  async inspect(): Promise<void> {
    const version = this.version;
    const table = this.current();
    const stale = () => version !== this.version;
    const looked = await this.look(table, stale, (share) => this.progress(version, share));
    if (!looked) return;
    const profiles = looked.map(({ profile }) => profile);
    const findings = gather(table, looked.map(({ report }) => report), profiles);
    if (stale()) return;
    this.spelled = new Map(findings.flatMap(({ kind, column, job }) => (kind === "similar" && column && job?.kind === "merge" ? [[column, new Set(job.groups.flatMap(({ from }) => from))]] : [])));
    if (this.view?.table === table) {
      const doubles = findings.find(({ kind }) => kind === "doubles");
      this.view = {
        ...this.view,
        sources: table.cells.map((now, place) => ({ now, was: null, stains: this.stainer(table, place) })),
        doubles: doubles?.job?.kind === "doubles" ? findDoubles(table, doubles.job).gone : null,
      };
    }
    this.tell({ version, columns: table.columns, profiles, findings });
  }

  /** The steps for everything that was ticked, in an order that makes sense. */
  async wash({ chosen, refused, kinds, id }: Calls["wash"]["in"]): Promise<Step[]> {
    return (await this.washed(this.current(), id, ({ id: name, kind, ticked }: Finding) => (kinds?.includes(kind) ?? true) && (chosen.includes(name) || (ticked && !refused.includes(name))))).steps;
  }

  seek({ stain, column, after }: Calls["seek"]["in"]): Calls["seek"]["out"] {
    const { order, ids, columns, sources } = this.shown();
    const places = sources.flatMap((source, place) => (source.now && (column === null || columns[place].id === column) ? [{ place, now: source.now, stains: source.stains }] : []));
    const size = (order ?? ids).length;
    for (let step = 1; step <= size; step += 1) {
      const row = (after + step) % size;
      const at = order ? order[row] : row;
      const hit = places.find(({ now, stains }) => stains(now[at]) === stain);
      if (hit) return { row, column: hit.place };
    }
    return null;
  }

  private async washed(from: Table, id: string, wanted: (finding: Finding) => boolean): Promise<{ steps: Step[]; table: Table; outcomes: Outcome[] }> {
    let table = from;
    const steps: Step[] = [];
    const outcomes: Outcome[] = [];
    for (let pass = 0, before = -1; pass < passes && steps.length > before; pass += 1) {
      before = steps.length;
      for (const kinds of rounds) {
        const looked = await this.look(table, () => false);
        if (!looked) break;
        const findings = gather(table, looked.map(({ report }) => report), looked.map(({ profile }) => profile)).filter((finding) => finding.job && wanted(finding));
        // The second time, one look is enough to see that nothing is left.
        if (!findings.length && pass) break;
        for (const finding of findings) {
          if (!finding.job || !kinds.includes(finding.kind)) continue;
          const step: Step = { id: `${id}${steps.length}`, ...finding.job };
          const outcome = run(table, step);
          if (!outcome.changed) continue;
          steps.push(step);
          outcomes.push(outcome);
          table = outcome.table;
        }
      }
    }
    return { steps, table, outcomes };
  }

  /** A programme that was made for another file, fitted to this one. */
  fit({ programme, id }: Calls["fit"]["in"]): Calls["fit"]["out"] {
    let count = 0;
    return fitProgramme(programme, this.current(), () => `${id}${count++}`);
  }

  values({ column, search, at }: Calls["values"]["in"]): Calls["values"]["out"] {
    const table = this.tableAt(at);
    const cells = table.cells[placeOf(table, column)] ?? [];
    const wanted = search.trim().toLowerCase();
    const values = [...countValues(cells)].filter(([value]) => !wanted || value.toLowerCase().includes(wanted));
    values.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return { values: values.slice(0, 500), all: values.length };
  }

  similar({ column, at }: Calls["similar"]["in"]): Calls["similar"]["out"] {
    const table = this.tableAt(at);
    const counts = countValues(table.cells[placeOf(table, column)] ?? []);
    counts.delete("");
    return similarGroups(counts).filter(({ spellings }) => new Set(spellings.map(({ value }) => trimSpaces(value, strayOnly))).size > 1);
  }

  copy({ from, to, columns, headings }: Calls["copy"]["in"]): string {
    const view = this.shown();
    const places = columns.map((id) => view.columns.findIndex((column) => column.id === id)).filter((place) => place >= 0);
    const rows = Array.from({ length: Math.min(to, (view.order ?? view.ids).length) - from }, (_, index) => (view.order ? view.order[from + index] : from + index));
    const table: Table = { columns: places.map((place) => view.columns[place]), cells: places.map((place) => rows.map((row) => view.sources[place].now?.[row] ?? "")), rows };
    const text = toClipboard(table);
    return headings ? text : text.slice(text.indexOf("\n") + 1);
  }

  /** The stages of a sheet, from the opened table to the clean one. */
  private async stages({ sheet, reading, steps }: SheetSteps): Promise<{ first: Stage; done: { step: Step; stage: Stage }[] }> {
    const { stage: first } = await this.read("main", sheet, reading);
    let stage = first;
    const done = steps.flatMap((step) => {
      if (step.off) return [];
      stage = this.advance(stage, step);
      return [{ step, stage }];
    });
    return { first, done };
  }

  async export({ sheets, options, name }: Calls["export"]["in"]): Promise<Made> {
    const tables: { name: string; table: Table }[] = [];
    for (const one of sheets) {
      const { first, done } = await this.stages(one);
      tables.push({ name: one.sheet || name, table: (done[done.length - 1]?.stage ?? first).table });
    }
    return toFile(tables, options);
  }

  /** Everything the steps have done to a sheet, as a table of its own. */
  async changes({ names, headings, read, options, name, ...one }: Calls["changes"]["in"]): Promise<Calls["changes"]["out"]> {
    const { first, done } = await this.stages(one);
    const list = done.map(({ step, stage }, index): Done => ({ name: names[one.steps.indexOf(step)], before: (done[index - 1]?.stage ?? first).table, after: stage.table, gone: stage.outcome?.gone }));
    const table = listChanges(list, headings, read);
    return { ...(await toFile([{ name, table }], options)), lines: table.rows.length };
  }

  /** The second table for a look-up, and how well each of its columns matches a column of the first. */
  async peek({ sheet, reading, column, at }: Calls["peek"]["in"]): Promise<Calls["peek"]["out"]> {
    const { table } = await this.read("second", sheet, reading);
    const first = this.tableAt(at);
    /** Every different value once: working out a key takes longer than finding out that it is known. */
    const keysOf = (cells: Cells) => new Set([...new Set(cells)].filter((value) => !isBlank(value)).map(evenKey));
    const own = keysOf(first.cells[placeOf(first, column)] ?? []);
    return {
      rows: table.rows.length,
      columns: table.columns.map(({ id, name }, place) => {
        const keys = keysOf(table.cells[place]);
        let hits = 0;
        for (const key of own) if (key && keys.has(key)) hits += 1;
        const samples = [...new Set(table.cells[place].filter((value) => !isBlank(value)))].slice(0, 3);
        return { id, name, kind: profileOf(table.cells[place].slice(0, 2000), name).kind, samples, share: own.size ? hits / own.size : 0 };
      }),
    };
  }

  async lookup({ sheet, reading, key, columns, id, name }: Calls["lookup"]["in"]): Promise<Lookup> {
    const { table } = await this.read("second", sheet, reading);
    const cellsOf = (column: string) => table.cells[placeOf(table, column)] ?? [];
    const nameOf = (column: string) => table.columns[placeOf(table, column)]?.name ?? "";
    const lookup: Lookup = { id, name, key: nameOf(key), keys: cellsOf(key), columns: columns.map((column) => ({ name: nameOf(column), values: cellsOf(column) })) };
    this.lookups.set(id, lookup);
    return lookup;
  }

  matches({ column, at, id, loose }: Calls["matches"]["in"]): readonly Near[] {
    const table = this.tableAt(at);
    const keys = this.lookups.get(id)?.keys ?? [];
    const even = loose ? evenKey : (value: string) => value;
    const known = new Set(keys.map(even));
    const open = [...countValues(table.cells[placeOf(table, column)] ?? [])].filter(([value]) => !isBlank(value) && !known.has(even(value)));
    const near = closest(open.map(([value]) => value), keys);
    const found = open.flatMap(([from, count]) => {
      const hit = near.get(from);
      return hit ? [{ from, count, ...hit }] : [];
    });
    return found.sort((a, b) => b.count - a.count || a.from.localeCompare(b.from)).slice(0, 500);
  }

  /** Washes one table of many, with a programme or with everything that is safe to do. */
  async batch({ id, book, sheet: wanted, name, file, language, columnName, programme }: Calls["batch"]["in"]): Promise<Washed> {
    const source = this.book?.id === book ? this.book.source : await openSource(name, new Uint8Array(await file.arrayBuffer()));
    const sheets = source.kind === "book" ? source.sheets : [""];
    this.book = null;
    const read = (one: string) => readTable(source, one, {}, (place) => columnName.replace("{index}", String(place)), language);
    const { sheet, value } = await firstOf(wanted === null ? sheets : [wanted], read);
    if (sheet !== sheets[sheets.length - 1]) this.book = { id: book, source };
    const opened = value.table;
    let table = opened;
    let outcomes: Outcome[];
    let steps: readonly Step[];
    let missing: readonly string[] = [];
    if (programme) {
      const fitted = fitProgramme(programme, opened);
      ({ steps, missing } = fitted);
      outcomes = steps.map((step) => {
        const outcome = run(table, step);
        table = outcome.table;
        return outcome;
      });
    } else ({ steps, table, outcomes } = await this.washed(opened, "b", ({ ticked }) => ticked));
    this.kept.set(id, { name, sheet: sheets.length > 1 ? sheet : "", table });
    const tally = new Map<Step["kind"], Washed["tally"][number]>();
    outcomes.forEach(({ changed, unit }, index) => tally.set(steps[index].kind, { kind: steps[index].kind, changed: (tally.get(steps[index].kind)?.changed ?? 0) + changed, unit }));
    const broken = steps.flatMap((step, index) => {
      const { unread, left, table: seen } = outcomes[index];
      const columns = [...(left ?? [])].flatMap(([id, { unread: values }]) => (values.size ? [seen.columns[placeOf(seen, id)].name] : []));
      return step.kind === "check" && unread ? [{ test: step.test, columns, count: unread }] : [];
    });
    return {
      sheet,
      sheets,
      hidden: source.kind === "book" ? source.hidden : [],
      found: value.found,
      rows: { before: opened.rows.length, after: table.rows.length },
      columns: { before: opened.columns.length, after: table.columns.length },
      corner: { before: cornerOf(opened), after: cornerOf(table) },
      tally: [...tally.values()].filter(({ changed }) => changed > 0),
      missing,
      broken,
    };
  }

  private keptAs(id: string): { name: string; sheet: string; table: Table } {
    const kept = this.kept.get(id);
    if (!kept) throw new Error(`No table ${id}`);
    return kept;
  }

  /** Clean tables of a batch as one file. */
  take({ ids, options }: Calls["take"]["in"]): Promise<Made> {
    const tables = ids.map((id) => {
      const { name, sheet, table } = this.keptAs(id);
      return { name: sheet || name.replace(/\.[^.]+$/, ""), table };
    });
    return toFile(tables, options);
  }

  async bundle({ files, options }: Calls["bundle"]["in"]): Promise<Made> {
    const entries: Entry[] = [];
    let cut = 0;
    for (const { ids, name } of files) {
      const made = await this.take({ ids, options });
      cut += made.cut;
      entries.push({ name, bytes: new Uint8Array(await made.file.arrayBuffer()) });
    }
    return { file: await zip(entries, new Date()), cut };
  }

  /** Puts the washed tables under each other. Columns with the same heading become one. */
  async gather({ ids, options, source, name }: Calls["gather"]["in"]): Promise<Calls["gather"]["out"]> {
    const kept = ids.map((id) => this.keptAs(id));
    const slots = new Map<string, { name: string; cells: string[] }>();
    let count = 0;
    const even = () => {
      for (const { cells } of slots.values()) while (cells.length < count) cells.push("");
    };
    for (const { table } of kept) {
      const seen = new Map<string, number>();
      table.columns.forEach((column, place) => {
        const key = headingKey(column.name) || column.name;
        // Two columns of one file never share a place, even when their headings look the same.
        const turn = (seen.get(key) ?? 0) + 1;
        seen.set(key, turn);
        let slot = slots.get(`${turn} ${key}`);
        if (!slot) {
          slot = { name: column.name, cells: new Array<string>(count).fill("") };
          slots.set(`${turn} ${key}`, slot);
        }
        for (const value of table.cells[place]) slot.cells.push(value);
      });
      count += table.rows.length;
      even();
    }
    const names = [...slots.values()].map((slot) => slot.name);
    const cells: Cells[] = [...slots.values()].map((slot) => slot.cells);
    if (source) {
      names.unshift(source);
      cells.unshift(kept.flatMap(({ name: from, sheet, table }) => new Array<string>(table.rows.length).fill(sheet ? `${from} (${sheet})` : from)));
    }
    const table: Table = { columns: uniqueNames(names).map((heading, place) => ({ id: `c${place}`, name: heading })), cells, rows: Array.from({ length: count }, (_, row) => row) };
    return { ...(await toFile([{ name, table }], options)), rows: count, columns: names.length };
  }

  /** Lets go of tables of a batch. */
  forget({ ids }: Calls["forget"]["in"]): null {
    for (const id of ids) this.kept.delete(id);
    // It can always be opened again.
    this.book = null;
    return null;
  }
}
