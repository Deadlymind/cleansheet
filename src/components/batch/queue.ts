/** Files waiting for the wash. They go in one after the other; changing the programme washes all of them again. */
import type { Programme } from "@/engine/programme";
import type { Corner } from "@/engine/table";
import { faultFrom, type MachineClient } from "@/machine/client";
import type { Fault, Washed } from "@/machine/types";

export type Item = {
  id: string;
  file: File;
  /** One of the files that came with the app. */
  sample: boolean;
  state: "waiting" | "washing" | "done" | "failed";
  /** What is known of the table before the wash. */
  corner: Corner | null;
  washed: Washed | null;
  fault: Fault | null;
};
type Machine = Pick<MachineClient, "call">;
type Words = { language: string; columnName: string };

export class Queue {
  private items: readonly Item[] = [];
  private own: readonly File[] = [];
  private readonly listeners = new Set<() => void>();
  private programme: Programme | null = null;
  private count = 0;
  /** Goes up with every change of programme, so that late answers can be told apart. */
  private round = 0;
  private busy = false;

  /** The samples hang on the line from the start, and go in with the first call of `use` or `go`. */
  constructor(
    private readonly machine: Machine,
    private readonly words: () => Words,
    samples: readonly { file: File; corner: Corner }[] = [],
  ) {
    this.items = samples.map(({ file, corner }) => this.item(file, true, corner));
  }

  private item(file: File, sample: boolean, corner: Corner | null = null): Item {
    this.count += 1;
    return { id: `f${this.count}`, file, sample, state: "waiting", corner, washed: null, fault: null };
  }

  readonly subscribe = (tell: () => void): (() => void) => {
    this.listeners.add(tell);
    return () => this.listeners.delete(tell);
  };
  readonly look = (): readonly Item[] => this.items;
  /** The visitor's own files. The list stays the same object until one is added or taken off. */
  readonly files = (): readonly File[] => this.own;

  private set(items: readonly Item[]): void {
    this.items = items;
    const own = items.filter(({ sample }) => !sample).map(({ file }) => file);
    if (own.length !== this.own.length || own.some((file, place) => file !== this.own[place])) this.own = own;
    for (const tell of this.listeners) tell();
  }
  private change(id: string, change: Partial<Item>): void {
    this.set(this.items.map((item) => (item.id === id ? { ...item, ...change } : item)));
  }

  /** Hangs files on the line. The first own files take the place of the samples. */
  add(files: readonly File[]): void {
    const stay = this.items.filter((item) => !item.sample);
    this.forget(this.items.filter((item) => item.sample));
    this.set([...stay, ...files.map((file) => this.item(file, false))]);
    this.go();
  }

  remove(id: string): void {
    this.forget(this.items.filter((item) => item.id === id));
    this.set(this.items.filter((item) => item.id !== id));
  }

  clear(): void {
    this.forget(this.items);
    this.set([]);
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
      const { id, file } = next;
      const round = this.round;
      this.change(id, { state: "washing" });
      try {
        const washed = await this.machine.call("batch", { id, name: file.name, file, ...this.words(), programme: this.programme });
        // Taken off the line in the meantime: the machine need not keep it.
        if (!this.items.some((item) => item.id === id)) void this.machine.call("forget", { ids: [id] }).catch(() => undefined);
        else if (round === this.round) this.change(id, { state: "done", washed, corner: washed.corner.before });
      } catch (error) {
        if (round === this.round) this.change(id, { state: "failed", washed: null, fault: faultFrom(error) });
      }
    }
    this.busy = false;
  }
}

export type Sums = { all: number; done: number; failed: number; rows: { before: number; after: number }; cells: number };
export function sumUp(items: readonly Item[]): Sums {
  const sums: Sums = { all: items.length, done: 0, failed: 0, rows: { before: 0, after: 0 }, cells: 0 };
  for (const { state, washed } of items) {
    if (state === "failed") sums.failed += 1;
    if (state !== "done" || !washed) continue;
    sums.done += 1;
    sums.rows.before += washed.rows.before;
    sums.rows.after += washed.rows.after;
    sums.cells += cellsCleaned(washed);
  }
  return sums;
}
export const cellsCleaned = ({ tally }: Washed): number => tally.reduce((sum, { unit, changed }) => sum + (unit === "cells" ? changed : 0), 0);
