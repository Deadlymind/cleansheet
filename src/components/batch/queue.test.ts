import { describe, expect, it } from "vitest";
import { makeProgramme } from "@/engine/programme";
import type { Call, Calls } from "@/machine/types";
import { Machine } from "@/machine/machine";
import { MachineClient } from "@/machine/client";
import { Queue, sumUp } from "./queue";

const words = () => ({ language: "en", columnName: "Column {index}" });
const file = (name: string, text: string) => new File([text], name);
const quiet = (queue: Queue) =>
  new Promise<void>((resolve) => {
    const look = () => {
      if (queue.look().every(({ state }) => state === "done" || state === "failed")) resolve();
      else setTimeout(look, 5);
    };
    look();
  });

/** Runs in this thread, as in a browser without workers. */
const machine = () => new MachineClient();

describe("many files", () => {
  it("washes one after the other and keeps the ones that fail", async () => {
    const queue = new Queue(machine(), words);
    queue.add([file("a.csv", "Name\n Ada \nBob\n"), file("b.csv", ""), file("c.csv", "Name\nCy\nCy\n")]);
    await quiet(queue);
    expect(queue.look().map(({ state, fault }) => [state, fault?.problem])).toEqual([["done", undefined], ["failed", "empty"], ["done", undefined]]);
    expect(sumUp(queue.look())).toEqual({ all: 3, done: 2, failed: 1, rows: { before: 4, after: 3 }, cells: 1 });
  });
  it("washes everything again with another programme", async () => {
    const queue = new Queue(machine(), words);
    queue.add([file("a.csv", "Name\n ada \n")]);
    queue.use(makeProgramme("p", "Shout", [{ id: "s", kind: "case", columns: ["c0"], mode: "upper", onlyFlat: false }], [{ id: "c0", name: "Name" }]));
    await quiet(queue);
    expect(queue.look()[0].washed?.corner.after.rows).toEqual([[" ADA "]]);
    queue.use(null);
    await quiet(queue);
    expect(queue.look()[0].washed?.corner.after.rows).toEqual([["ada"]]);
  });
  it("lets own files take the place of samples", async () => {
    const queue = new Queue(machine(), words, [{ file: file("sample.csv", "A\n1\n"), corner: { headings: ["A"], rows: [["1"]] } }]);
    expect(queue.look()[0]).toMatchObject({ sample: true, state: "waiting" });
    expect(queue.files()).toEqual([]);
    queue.go();
    await quiet(queue);
    queue.add([file("mine.csv", "A\n1\n")]);
    queue.add([file("too.csv", "A\n1\n")]);
    await quiet(queue);
    expect(queue.look().map((item) => item.file.name)).toEqual(["mine.csv", "too.csv"]);
    const files = queue.files();
    queue.use(makeProgramme("p", "Nothing", [], []));
    await quiet(queue);
    expect(queue.files()).toBe(files);
  });
  it("forgets a file that is taken off while it is in the wash", async () => {
    const real = new Machine();
    const forgotten: string[] = [];
    let open: () => void = () => undefined;
    const slow = {
      call: async <Kind extends Call>(call: Kind, input: Calls[Kind]["in"]): Promise<Calls[Kind]["out"]> => {
        if (call === "forget") forgotten.push(...(input as Calls["forget"]["in"]).ids);
        if (call === "batch") await new Promise<void>((resolve) => (open = resolve));
        return real.answer(call, input) as Calls[Kind]["out"];
      },
    };
    const queue = new Queue(slow, words);
    queue.add([file("a.csv", "Name\nAda\n")]);
    const [{ id }] = queue.look();
    queue.remove(id);
    open();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(queue.look()).toEqual([]);
    expect(forgotten).toEqual([id, id]);
  });
});
