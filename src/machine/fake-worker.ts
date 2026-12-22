/** Stands in for the browser's worker in tests. It runs the real machine in this thread, one question after the other. */
import { faultOf, Machine } from "./machine";
import type { Answer, Request } from "./types";

type Event = { data: Answer };
type Fault = { preventDefault: () => void; message?: string };

export class FakeWorker {
  /** Every worker that was made, the newest last. */
  static made: FakeWorker[] = [];
  /** Says which question keeps a worker busy for ever. */
  static hangs: (request: Request) => boolean = () => false;
  /** Makes workers that never come to life, as when their file cannot be loaded. */
  static broken = false;

  static reset(): void {
    FakeWorker.made = [];
    FakeWorker.hangs = () => false;
    FakeWorker.broken = false;
  }

  onmessage: ((event: Event) => void) | null = null;
  onerror: ((event: Fault) => void) | null = null;
  ended = false;
  private readonly machine = new Machine(
    (report) => this.say({ report }),
    (version, done) => this.say({ progress: { version, done } }),
    undefined,
    Date.now(),
  );
  private line: Promise<unknown> = Promise.resolve();

  constructor() {
    FakeWorker.made.push(this);
    if (FakeWorker.broken) setTimeout(() => this.onerror?.({ preventDefault: () => undefined }));
  }

  postMessage(request: Request): void {
    if (FakeWorker.broken) return;
    this.line = this.line.then(() => (FakeWorker.hangs(request) ? new Promise(() => undefined) : this.work(request)));
  }

  terminate(): void {
    this.ended = true;
  }

  private async work({ id, call, in: input }: Request): Promise<void> {
    try {
      this.say({ id, out: await this.machine.answer(call, input) });
      if (call === "show") await this.machine.inspect();
    } catch (error) {
      this.say({ id, fault: faultOf(error) });
    }
  }

  private say(answer: Answer): void {
    setTimeout(() => {
      if (!this.ended) this.onmessage?.({ data: answer });
    });
  }
}
