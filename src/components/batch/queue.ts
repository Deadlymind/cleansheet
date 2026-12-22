/** Tables waiting for the wash. They go in one after the other; changing the programme washes all of them again. */
import type { Programme } from "@/engine/programme";
import type { Corner } from "@/engine/table";
import { faultFrom, type MachineClient } from "@/machine/client";
import type { Fault, Washed } from "@/machine/types";

/** One cloth on the line: a text file, or one worksheet of a workbook. */
export type Item = {
  id: string;
  file: File;
  /** The same for every worksheet of one file. */
  book: string;
  /** The worksheet. Empty when it is the only one, and null until the file has been opened. */
  sheet: string | null;
  /** One of the files that came with the app. */
  sample: boolean;
  state: "waiting" | "washing" | "done" | "failed";
  /** What is known of the table before the wash. */
  corner: Corner | null;
  washed: Washed | null;
  fault: Fault | null;
};
/** One of the visitor's files. `sheets` names the worksheets that are left on the line, or is null for all of them. */
export type Own = { file: File; sheets: readonly string[] | null };
type Machine = Pick<MachineClient, "call">;
type Words = { language: string; columnName: string };

/** How long a programme with a search pattern may take: some patterns never come to an end. */
const patienceFor = ({ size }: File): number => 20_000 + size / 1000;

export class Queue {
  private items: readonly Item[] = [];
  private own: readonly Own[] = [];
  private readonly listeners = new Set<() => void>();
  /** How many worksheets each file has, by `book`. */
  private readonly sheets = new Map<string, number>();
  private programme: Programme | null = null;
  private count = 0;
  /** Goes up with every change of programme, so that late answers can be told apart. */
  private round = 0;
  private busy = false;
  /** The table that is in the wash. */
  private inside = "";
  /** It was taken off and hung up again meanwhile, so the machine has been told to forget what comes out. */
  private twice = false;

  /** The samples hang on the line from the start, and go in with the first call of `use` or `go`. */
  constructor(
    private readonly machine: Machine,
    private readonly words: () => Words,
    samples: readonly { file: File; corner: Corner }[] = [],
    private readonly patience = patienceFor,
  ) {
    this.items = samples.map(({ file, corner }) => ({ ...this.item(file), sample: true, corner }));
  }

  private item(file: File, sheet: string | null = null, book?: string): Item {
    this.count += 1;
    const id = `f${this.count}`;
    return { id, file, book: book ?? id, sheet, sample: false, state: "waiting", corner: null, washed: null, fault: null };
  }

  readonly subscribe = (tell: () => void): (() => void) => {
    this.listeners.add(tell);
    return () => this.listeners.delete(tell);
  };
  readonly look = (): readonly Item[] => this.items;
  /** The visitor's own files. The list stays the same object until something is added or taken off. */
  readonly files = (): readonly Own[] => this.own;

  private set(items: readonly Item[]): void {
    this.items = items;
    const books = [...new Set(items.flatMap(({ book, sample }) => (sample ? [] : [book])))];
    const own = books.map((book): Own => {
      const tables = items.filter((item) => item.book === book);
      const sheets = tables.flatMap(({ sheet }) => (sheet ? [sheet] : []));
      return { file: tables[0].file, sheets: sheets.length && sheets.length !== this.sheets.get(book) ? sheets : null };
    });
    const same = ({ file, sheets }: Own, place: number) => file === this.own[place].file && JSON.stringify(sheets) === JSON.stringify(this.own[place].sheets);
    if (own.length !== this.own.length || !own.every(same)) this.own = own;
    for (const tell of this.listeners) tell();
  }
  private change(id: string, change: Partial<Item>): void {
    this.set(this.items.map((item) => (item.id === id ? { ...item, ...change } : item)));
  }

  /** Hangs files on the line. The first own files take the place of the samples. */
  add(files: readonly (File | Own)[]): void {
    const fresh = files.flatMap((one) => {
      const { file, sheets } = one instanceof File ? { file: one, sheets: null } : one;
      const first = this.item(file, sheets?.[0]);
      return [first, ...(sheets ?? []).slice(1).map((sheet) => this.item(file, sheet, first.book))];
    });
    this.forget(this.items.filter((item) => item.sample));
    this.set([...this.items.filter((item) => !item.sample), ...fresh]);
    this.go();
  }

  /** Takes tables off the line. What it returns hangs them up again where they were, and washes them once more. */
  remove(ids: readonly string[]): () => void {
    const before = this.items;
    const gone = before.filter(({ id }) => ids.includes(id));
    this.forget(gone);
    this.set(before.filter((item) => !gone.includes(item)));
    return () => {
      const back = gone.filter(({ id }) => !this.items.some((item) => item.id === id)).map((item): Item => ({ ...item, state: "waiting", fault: null }));
      const places = new Map(before.map(({ id }, place) => [id, place]));
      const placeOf = ({ id }: Item) => places.get(id) ?? before.length;
      this.twice ||= back.some(({ id }) => id === this.inside);
      this.set([...back, ...this.items].sort((one, other) => placeOf(one) - placeOf(other)));
      this.go();
    };
  }

  clear(): () => void {
    return this.remove(this.items.map(({ id }) => id));
  }

  /** Null is the basic wash: everything that is safe to do. */
  use(programme: Programme | null): void {
    if (JSON.stringify(programme) === JSON.stringify(this.programme)) return;
    this.programme = programme;
    this.round += 1;
    this.set(this.items.map((item) => ({ ...item, state: "waiting", fault: null })));
    this.go();
  }

  go(): void {
    void this.work();
  }

  private forget(items: readonly Item[]): void {
    if (items.length) void this.machine.call("forget", { ids: items.map(({ id }) => id) }).catch(() => undefined);
  }

  private async work(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    for (let next = this.items.find(({ state }) => state === "waiting"); next; next = this.items.find(({ state }) => state === "waiting")) {
      const { id, book, sheet, file } = next;
      const { round, programme } = this;
      const searches = programme?.steps.some((step) => step.kind === "replace" && step.pattern);
      this.inside = id;
      this.twice = false;
      this.change(id, { state: "washing" });
      try {
        const washed = await this.machine.call("batch", { id, book, sheet: sheet || null, name: file.name, file, ...this.words(), programme }, searches ? this.patience(file) : undefined);
        // Taken off the line in the meantime: the machine need not keep it.
        if (!this.items.some((item) => item.id === id)) void this.machine.call("forget", { ids: [id] }).catch(() => undefined);
        else if (round === this.round && !this.twice) this.hang(id, washed);
      } catch (error) {
        const fault = faultFrom(error);
        // The machine had to be stopped, and everything it had washed went with it.
        if (fault.problem === "tooSlow") this.set(this.items.map((item) => (item.state === "done" ? { ...item, state: "waiting" } : item)));
        if (round === this.round) this.change(id, { state: "failed", washed: null, fault });
      }
    }
    this.inside = "";
    this.busy = false;
  }

  /** Puts a clean table on the line. A workbook may turn out to have more of them: they follow right behind the first. */
  private hang(id: string, washed: Washed): void {
    const at = this.items.findIndex((item) => item.id === id);
    const item = this.items[at];
    const { sheet, sheets, corner } = washed;
    const several = sheets.length > 1;
    const others = several && item.sheet === null ? sheets.filter((other) => other !== sheet).map((other) => ({ ...this.item(item.file, other, item.book), sample: item.sample })) : [];
    this.sheets.set(item.book, sheets.length);
    this.set([...this.items.slice(0, at), { ...item, sheet: several ? sheet : "", state: "done", washed, corner: corner.before }, ...others, ...this.items.slice(at + 1)]);
  }
}

export type Sums = { files: number; /** Files that are through, whatever came of it. */ through: number; rows: { before: number; after: number }; cells: number };
export function sumUp(items: readonly Item[]): Sums {
  const books = new Map<string, boolean>();
  const rows = { before: 0, after: 0 };
  let cells = 0;
  for (const { book, state, washed } of items) {
    books.set(book, (books.get(book) ?? true) && (state === "done" || state === "failed"));
    if (state !== "done" || !washed) continue;
    rows.before += washed.rows.before;
    rows.after += washed.rows.after;
    cells += cellsCleaned(washed);
  }
  return { files: books.size, through: [...books.values()].filter(Boolean).length, rows, cells };
}
export const cellsCleaned = ({ tally }: Washed): number => tally.reduce((sum, { unit, changed }) => sum + (unit === "cells" ? changed : 0), 0);
