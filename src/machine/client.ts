/** The page's side of the washing machine. */
import type { Step } from "@/engine/steps";
import type { Answer, Call, Calls, Fault, Report, Slot } from "./types";

/** A file or a step that did not work, with the reason. */
export class MachineError extends Error {
  constructor(readonly fault: Fault) {
    super(`${fault.problem} ${fault.detail}`.trim());
    this.name = "MachineError";
  }
}

export const faultFrom = (error: unknown): Fault => (error instanceof MachineError ? error.fault : { problem: "unexpected", detail: error instanceof Error ? error.message : String(error) });

type Waiting = { call: Call; input: unknown; resolve: (out: never) => void; reject: (error: Error) => void };
export type Listener = { report?: (report: Report) => void; progress?: (version: number, done: number) => void };

export class MachineClient {
  private worker: Worker | null = null;
  private started = false;
  private heard = false;
  /** Where a browser has no workers, the machine runs in the page. */
  private local: Promise<{ answer: (call: Call, input: unknown) => unknown; inspect: () => Promise<void> }> | null = null;
  private waiting = new Map<number, Waiting>();
  private count = 0;
  private sent = new Set<string>();
  /** The files that are open in the worker, to open them again in the next one. */
  private files = new Map<Slot, Calls["open"]["in"]>();

  constructor(private readonly listener: Listener = {}) {}

  /** The worker starts with the first question. Making a client costs nothing. */
  private start(): void {
    if (this.started) return;
    this.started = true;
    try {
      const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      this.worker = worker;
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (this.worker === worker) this.hear(data);
      };
      worker.onerror = (event) => {
        event.preventDefault();
        if (this.worker !== worker) return;
        if (this.heard) this.fail(new MachineError({ problem: "unexpected", detail: event.message ?? "" }));
        else this.moveIn();
      };
    } catch {
      this.worker = null;
    }
  }

  /**
   * Asks the machine. With `patience` (milliseconds) a question that takes longer is given up: a search pattern
   * can keep the worker busy for ever, and nothing but ending the worker stops it.
   */
  call<Kind extends Call>(call: Kind, input: Calls[Kind]["in"], patience?: number): Promise<Calls[Kind]["out"]> {
    this.start();
    if (!this.worker) return this.callHere(call, input);
    this.count += 1;
    const id = this.count;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { call, input, resolve, reject });
      this.worker?.postMessage({ id, call, in: input });
      if (patience !== undefined) this.watch(id, patience);
    });
  }

  /** While an older question is being worked on, this one may only be waiting for its turn, so it gets more time. */
  private watch(id: number, patience: number, more = 3): void {
    setTimeout(() => {
      if (!this.waiting.has(id)) return;
      if (more && this.waiting.keys().next().value !== id) this.watch(id, patience, more - 1);
      else void this.giveUp(id);
    }, patience);
  }

  /** Ends the worker. The next one opens the same files first, and then gets the questions that were still waiting behind the slow one. */
  private async giveUp(slow: number): Promise<void> {
    const given = this.waiting.get(slow);
    const others = [...this.waiting].filter(([id]) => id !== slow);
    const files = [...this.files.values()];
    this.close();
    this.start();
    const opened = files.map((file) => this.call("open", file));
    for (const [id, one] of others) {
      this.waiting.set(id, one);
      this.worker?.postMessage({ id, call: one.call, in: one.input });
    }
    if (!this.worker) this.moveIn();
    await Promise.allSettled(opened);
    given?.reject(new MachineError({ problem: "tooSlow", detail: "" }));
  }

  /** A worker that never came to life will not do so later either. From now on the machine runs in the page, beginning with the open questions. */
  private moveIn(): void {
    const waiting = [...this.waiting.values()];
    this.worker?.terminate();
    this.worker = null;
    this.waiting.clear();
    for (const { call, input, resolve, reject } of waiting) this.callHere(call, input as never).then((out) => resolve(out as never), reject);
  }

  private async callHere<Kind extends Call>(call: Kind, input: Calls[Kind]["in"]): Promise<Calls[Kind]["out"]> {
    const { faultOf, Machine } = await import("./machine");
    this.local ??= Promise.resolve(
      new Machine(
        (report) => this.listener.report?.(report),
        (version, done) => this.listener.progress?.(version, done),
        () => new Promise((resolve) => setTimeout(resolve)),
        Date.now(),
      ),
    );
    const machine = await this.local;
    try {
      const out = (await machine.answer(call, input)) as Calls[Kind]["out"];
      if (call === "show") void machine.inspect().catch(() => {});
      return out;
    } catch (error) {
      throw new MachineError(faultOf(error));
    }
  }

  private hear(answer: Answer): void {
    this.heard = true;
    if ("report" in answer) this.listener.report?.(answer.report);
    else if ("progress" in answer) this.listener.progress?.(answer.progress.version, answer.progress.done);
    else {
      const waiting = this.waiting.get(answer.id);
      this.waiting.delete(answer.id);
      if ("fault" in answer) return waiting?.reject(new MachineError(answer.fault));
      if (waiting?.call === "open") {
        const file = waiting.input as Calls["open"]["in"];
        this.files.set(file.slot, file);
      }
      waiting?.resolve(answer.out as never);
    }
  }

  private fail(error: Error): void {
    for (const { reject } of this.waiting.values()) reject(error);
    this.waiting.clear();
  }

  /** The columns of a second table can be large. They are sent once, and after that only their name. */
  pack<Kind extends Step>(step: Kind): Kind {
    if (step.kind !== "lookup") return step;
    const { table } = step;
    if (!this.sent.has(table.id)) {
      this.sent.add(table.id);
      return step;
    }
    return { ...step, table: { ...table, keys: [], columns: table.columns.map(({ name }) => ({ name, values: [] })) } };
  }

  /** Stops the worker and forgets every table. Open questions stay unanswered; the next one starts afresh. */
  close(): void {
    this.worker?.terminate();
    this.worker = null;
    this.local = null;
    this.started = false;
    this.heard = false;
    this.waiting.clear();
    this.sent.clear();
    this.files.clear();
  }
}
