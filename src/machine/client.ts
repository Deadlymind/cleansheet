/** The page's side of the washing machine. */
import type { Step } from "@/engine/steps";
import type { Answer, Call, Calls, Fault, Report } from "./types";

/** A file or a step that did not work, with the reason. */
export class MachineError extends Error {
  constructor(readonly fault: Fault) {
    super(`${fault.problem} ${fault.detail}`.trim());
    this.name = "MachineError";
  }
}

export const faultFrom = (error: unknown): Fault => (error instanceof MachineError ? error.fault : { problem: "unexpected", detail: error instanceof Error ? error.message : String(error) });

type Waiting = { resolve: (out: never) => void; reject: (error: Error) => void };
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

  constructor(private readonly listener: Listener = {}) {}

  /** The worker starts with the first question. Making a client costs nothing. */
  private start(): void {
    if (this.started) return;
    this.started = true;
    try {
      this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = ({ data }: MessageEvent<Answer>) => this.hear(data);
      this.worker.onerror = (event) => {
        event.preventDefault();
        // A worker that never came to life will not do so later either.
        if (!this.heard) this.worker = null;
        this.fail(new MachineError({ problem: "unexpected", detail: event.message ?? "" }));
      };
    } catch {
      this.worker = null;
    }
  }

  call<Kind extends Call>(call: Kind, input: Calls[Kind]["in"]): Promise<Calls[Kind]["out"]> {
    this.start();
    if (!this.worker) return this.callHere(call, input);
    this.count += 1;
    const id = this.count;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker?.postMessage({ id, call, in: input });
    });
  }

  private async callHere<Kind extends Call>(call: Kind, input: Calls[Kind]["in"]): Promise<Calls[Kind]["out"]> {
    const { faultOf, Machine } = await import("./machine");
    this.local ??= Promise.resolve(
      new Machine(
        (report) => this.listener.report?.(report),
        (version, done) => this.listener.progress?.(version, done),
        () => new Promise((resolve) => setTimeout(resolve)),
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
      if ("fault" in answer) waiting?.reject(new MachineError(answer.fault));
      else waiting?.resolve(answer.out as never);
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
    this.waiting.clear();
    this.sent.clear();
  }
}
