/**
 * What the editor shows of the table in the washing machine. It asks for the rows near the screen,
 * keeps the old ones until the new ones are there, and tells the page when something has changed.
 */
import type { CellEdit, Step } from "@/engine/steps";
import { faultFrom, MachineClient } from "@/machine/client";
import type { Ask, Calls, Fault, Report, Shown, ShownRow } from "@/machine/types";
import { naturalWidth, pairWidth } from "./widths";

const block = 64;
/** Rows further away are forgotten and asked for again. */
const keptBlocks = 40;

export type Seen = {
  /** Counts the opened files. */
  file: number;
  shown: Shown | null;
  /** What was asked to get this table. */
  ask: Ask | null;
  report: Report | null;
  /** How much of the table has been looked at, from 0 to 1. */
  looked: number;
  /** The next table is in the making. */
  busy: boolean;
  /** Goes up when rows have come in. */
  stamp: number;
  /** Cells with a new text, as "row column". They light up for a moment. */
  fresh: ReadonlySet<string>;
  /** Goes up with every new set of them. */
  wave: number;
  /** How wide each column wants to be. Decided when it first appears, so that columns do not jump about. */
  widths: ReadonlyMap<string, number>;
  /** What columns need while a tool is tried out and the old text stands beside the new one. */
  spread: ReadonlyMap<string, number>;
  /** Steps with a search pattern that did not come to an end. They are left out. */
  slow: readonly Step[];
  fault: Fault | null;
};
const none: ReadonlySet<string> = new Set();
const noWidths: ReadonlyMap<string, number> = new Map();
const start: Seen = { file: 0, shown: null, ask: null, report: null, looked: 0, busy: false, stamp: 0, fresh: none, wave: 0, widths: noWidths, spread: noWidths, slow: [], fault: null };

const hasPattern = (step: Step | null | undefined): step is Step => step?.kind === "replace" && step.pattern && !step.off;

export class TableSource {
  readonly machine: MachineClient;
  private seen = start;
  private readonly listeners = new Set<() => void>();
  private readonly blocks = new Map<number, { mark: number; rows: readonly ShownRow[] }>();
  private readonly asked = new Set<string>();
  /** Blocks with an older mark are still good to look at, but have to be asked for again. */
  private mark = 0;
  private range: readonly [from: number, to: number] = [0, 40];
  private next: Ask | null = null;
  private running = false;
  private file = 0;
  private turn = 0;
  private late: Report | null = null;
  private waiting: ((report: Report) => void)[] = [];
  private calm: ReturnType<typeof setTimeout> | undefined;
  /** Patterns that have come to an end before. */
  private readonly quick = new WeakSet<Step>();

  /** `patience`: how many milliseconds a table with a search pattern may take, before the size of the table is added. */
  constructor(private readonly patience = 10_000) {
    this.machine = new MachineClient({
      report: (report) => {
        this.late = report;
        this.settle();
      },
      progress: (version, looked) => {
        if (version === this.seen.shown?.version && looked < 1) this.publish({ looked });
      },
    });
  }

  readonly look = (): Seen => this.seen;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(change: Partial<Seen>): void {
    this.seen = { ...this.seen, ...change };
    for (const listener of this.listeners) listener();
  }

  /**
   * Reads a file. The table on screen stays until the first rows of the new one are asked for.
   * `token` names the file in later questions. Null when another file came in between.
   */
  async open(input: Omit<Calls["open"]["in"], "slot">): Promise<(Calls["open"]["out"] & { token: number }) | null> {
    this.turn += 1;
    const turn = this.turn;
    const opened = await this.machine.call("open", { ...input, slot: "main" });
    if (turn !== this.turn) return null;
    this.file += 1;
    this.next = null;
    this.waiting = [];
    return { ...opened, token: this.file };
  }

  /** Shows the table for these steps. While one table is in the making, only the newest question waits. */
  show(ask: Ask, token = this.file): void {
    if (token !== this.file) return;
    this.next = ask;
    if (!this.running) void this.work();
  }

  /** A step the way the machine gets it. */
  pack(step: Step): Step {
    return this.seen.slow.includes(step) ? { ...step, off: true } : this.machine.pack(step);
  }

  /** A pattern such as (a+)+$ can take longer than anybody lives. The newest one is the one to blame. */
  private blame(patterns: readonly Step[]): void {
    const fresh = patterns.filter((step) => !this.quick.has(step));
    this.publish({ slow: [...this.seen.slow, ...(fresh.length ? fresh : patterns)] });
  }

  private async work(): Promise<void> {
    this.running = true;
    this.publish({ busy: true });
    while (this.next) {
      const ask = this.next;
      const file = this.file;
      this.next = null;
      const stale = () => file !== this.file || this.next !== null;
      const tried = ask.trial?.step && !this.seen.slow.includes(ask.trial.step) ? ask.trial.step : null;
      const patterns = [...ask.steps, tried].filter(hasPattern).filter((step) => !this.seen.slow.includes(step));
      const size = this.seen.shown?.opened;
      const patience = patterns.length ? this.patience + ((size?.rows ?? 0) * (size?.columns.length ?? 0)) / 1000 : undefined;
      try {
        const shown = await this.machine.call("show", { ...ask, steps: ask.steps.map((step) => this.pack(step)), trial: ask.trial && { ...ask.trial, step: tried && this.pack(tried) } }, patience);
        for (const step of patterns) this.quick.add(step);
        if (!shown || stale()) continue;
        // Its first rows come along, so that the old table turns into the new one without a gap.
        const size = Math.max(block, this.range[1] - this.range[0]);
        const first = Math.max(0, Math.min(this.range[0], shown.rows - size));
        const from = Math.floor(first / block) * block;
        const rows = await this.machine.call("rows", { version: shown.version, from, to: Math.ceil((first + size) / block) * block });
        if (!rows || stale()) continue;
        this.take(file, ask, shown, from, rows);
      } catch (error) {
        if (faultFrom(error).problem === "tooSlow") {
          this.blame(patterns);
          if (file === this.file) this.next ??= ask;
        } else if (!stale()) this.publish({ file, ask, shown: null, report: null, fresh: none, fault: faultFrom(error) });
      }
    }
    this.running = false;
    this.publish({ busy: false });
  }

  private take(file: number, ask: Ask, shown: Shown, from: number, rows: readonly ShownRow[]): void {
    const { seen } = this;
    const same = file === seen.file && seen.shown !== null;
    const fresh = same && seen.ask?.steps !== ask.steps ? this.changes(seen.shown, shown, rows) : none;
    this.blocks.clear();
    this.asked.clear();
    this.mark += 1;
    for (let row = 0; row < rows.length; row += block) this.blocks.set((from + row) / block, { mark: this.mark, rows: rows.slice(row, row + block) });
    clearTimeout(this.calm);
    // Rows that scroll back into view later should not light up again.
    if (fresh.size) this.calm = setTimeout(() => this.publish({ fresh: none }), 1700);
    this.publish({ file, ask, shown, fault: null, fresh, wave: seen.wave + (fresh.size ? 1 : 0), widths: this.measured(shown, rows, same ? seen.widths : noWidths), spread: this.spreadOf(ask, shown, rows), looked: 0, stamp: seen.stamp + 1, ...(!same && { report: null }) });
    this.settle();
  }

  private measured({ columns }: Shown, rows: readonly ShownRow[], known: ReadonlyMap<string, number>): ReadonlyMap<string, number> {
    const wide = columns.flatMap(({ id, name }, place) => (known.has(id) ? [] : [[id, naturalWidth(name, rows.slice(0, 80).map(({ cells, was }) => cells[place] || (was?.[place] ?? "")))] as const]));
    return wide.length ? new Map([...known, ...wide]) : known;
  }

  /** Columns only grow while the same tool is open, so that they do not jump with every key. */
  private spreadOf({ trial }: Ask, { columns }: Shown, rows: readonly ShownRow[]): ReadonlyMap<string, number> {
    const { ask, spread } = this.seen;
    if (!trial?.step) return noWidths;
    const wide = new Map(ask?.trial?.step?.id === trial.step.id ? spread : noWidths);
    columns.forEach(({ id }, place) => {
      const pairs = rows.slice(0, 80).flatMap(({ cells, was }) => (was?.[place] === undefined ? [] : [[cells[place], was[place]] as const]));
      if (pairs.length) wide.set(id, Math.max(wide.get(id) ?? 0, pairWidth(pairs)));
    });
    return wide;
  }

  /** Which of the new rows say something else than they did a moment ago. */
  private changes(before: Shown | null, after: Shown, rows: readonly ShownRow[]): ReadonlySet<string> {
    const places = new Map(before?.columns.map(({ id }, place) => [id, place]));
    const old = new Map([...this.blocks.values()].flatMap((one) => one.rows).map((row) => [row.id, row]));
    const fresh = new Set<string>();
    for (const row of rows) {
      const was = old.get(row.id);
      if (!was) continue;
      after.columns.forEach(({ id }, place) => {
        const from = places.get(id);
        if (from !== undefined && was.cells[from] !== row.cells[place]) fresh.add(`${row.id} ${id}`);
      });
    }
    return fresh;
  }

  /** Findings come a little later than the table, and stains with them. */
  private settle(): void {
    if (!this.late || this.late.version !== this.seen.shown?.version) return;
    const report = this.late;
    this.late = null;
    this.mark += 1;
    this.asked.clear();
    this.publish({ report, looked: 1 });
    this.want(...this.range);
    for (const tell of this.waiting.splice(0)) tell(report);
  }

  /** The findings of the file that is open now, as soon as there are some. */
  reported(): Promise<Report> {
    const { file, report } = this.seen;
    return report && file === this.file ? Promise.resolve(report) : new Promise((resolve) => this.waiting.push(resolve));
  }

  /** The grid shows these rows now. Whatever is missing of them is on its way. */
  want(from: number, to: number): void {
    this.range = [from, to];
    const { shown } = this.seen;
    if (!shown) return;
    const last = Math.min(Math.ceil(shown.rows / block), Math.ceil(to / block));
    for (let at = Math.floor(from / block); at < last; at += 1) {
      const key = `${this.mark} ${at}`;
      if (this.blocks.get(at)?.mark === this.mark || this.asked.has(key)) continue;
      this.asked.add(key);
      void this.load(shown.version, at, this.mark);
    }
  }
  private async load(version: number, at: number, mark: number): Promise<void> {
    const rows = await this.machine.call("rows", { version, from: at * block, to: (at + 1) * block }).catch(() => null);
    if (!rows || version !== this.seen.shown?.version || (this.blocks.get(at)?.mark ?? 0) > mark) return;
    this.blocks.set(at, { mark, rows });
    if (this.blocks.size > keptBlocks) {
      const middle = (this.range[0] + this.range[1]) / 2 / block;
      const far = [...this.blocks.keys()].sort((a, b) => Math.abs(b - middle) - Math.abs(a - middle));
      for (const one of far.slice(0, this.blocks.size - keptBlocks)) this.blocks.delete(one);
    }
    this.publish({ stamp: this.seen.stamp + 1 });
  }

  row(index: number): ShownRow | undefined {
    return this.blocks.get(Math.floor(index / block))?.rows[index % block];
  }

  /** Shows texts typed by hand at once. The machine confirms them a moment later. */
  write(cells: readonly CellEdit[]): void {
    const { shown } = this.seen;
    if (!shown) return;
    const places = new Map(shown.columns.map(({ id }, place) => [id, place]));
    const byRow = new Map<number, CellEdit[]>();
    for (const cell of cells) byRow.set(cell.row, [...(byRow.get(cell.row) ?? []), cell]);
    for (const [at, { mark, rows }] of this.blocks) {
      if (!rows.some(({ id }) => byRow.has(id))) continue;
      const next = rows.map((row) => {
        const edits = byRow.get(row.id);
        if (!edits) return row;
        const texts = [...row.cells];
        for (const { column, value } of edits) {
          const place = places.get(column);
          if (place !== undefined) texts[place] = value;
        }
        return { ...row, cells: texts, stains: undefined };
      });
      this.blocks.set(at, { mark, rows: next });
    }
    this.publish({ stamp: this.seen.stamp + 1 });
  }

  /** Lets go of the file and stops the machine. */
  close(): void {
    this.turn += 1;
    this.file += 1;
    this.next = null;
    this.late = null;
    this.waiting = [];
    clearTimeout(this.calm);
    this.blocks.clear();
    this.asked.clear();
    this.machine.close();
    this.seen = { ...start, file: this.file };
  }
}
