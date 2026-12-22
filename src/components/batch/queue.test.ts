import { describe, expect, it } from "vitest";
import { exportDefaults } from "@/engine/export";
import { makeProgramme } from "@/engine/programme";
import { ordersBook } from "@/engine/sample";
import { MachineClient, MachineError } from "@/machine/client";
import { Machine } from "@/machine/machine";
import type { Call, Calls } from "@/machine/types";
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
    expect(sumUp(queue.look())).toEqual({ files: 3, through: 3, rows: { before: 4, after: 3 }, cells: 1 });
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
  it("hangs every worksheet of a workbook on the line, right behind the first", async () => {
    const book = new File([await ordersBook()], "q3.xlsx");
    const queue = new Queue(machine(), words);
    queue.add([book, file("a.csv", "Name\nAda\n")]);
    await quiet(queue);
    const names = () => queue.look().map((item) => [item.file.name, item.sheet]);
    expect(names()).toEqual([["q3.xlsx", "Q3 Orders"], ["q3.xlsx", "Sales Reps"], ["a.csv", ""]]);
    expect(sumUp(queue.look())).toMatchObject({ files: 2, through: 2 });
    expect(queue.files()).toEqual([{ file: book, sheets: null }, { file: queue.look()[2].file, sheets: null }]);
    // Another programme washes both again, and finds no third one.
    queue.use(makeProgramme("p", "Nothing", [], []));
    await quiet(queue);
    expect(names()).toHaveLength(3);
    // What is taken off stays off after a reload.
    queue.remove([queue.look()[0].id]);
    const kept = queue.files();
    expect(kept[0]).toEqual({ file: book, sheets: ["Sales Reps"] });
    const next = new Queue(machine(), words);
    next.add(kept);
    await quiet(next);
    expect(next.look().map((item) => [item.file.name, item.sheet, item.state])).toEqual([["q3.xlsx", "Sales Reps", "done"], ["a.csv", "", "done"]]);
    expect(next.files()).toEqual(kept);
  });
  it("hangs tables up again where they were", async () => {
    const queue = new Queue(machine(), words);
    queue.add(["a", "b", "c"].map((name) => file(`${name}.csv`, "Name\n Ada \n")));
    await quiet(queue);
    const names = () => queue.look().map((item) => item.file.name);
    const back = queue.remove([queue.look()[1].id]);
    queue.add([file("d.csv", "Name\nBo\n")]);
    expect(names()).toEqual(["a.csv", "c.csv", "d.csv"]);
    // The programme may have changed in the meantime.
    queue.use(makeProgramme("p", "Nothing", [], []));
    back();
    back();
    expect(names()).toEqual(["a.csv", "b.csv", "c.csv", "d.csv"]);
    await quiet(queue);
    expect(queue.look().map((item) => item.washed?.corner.after.rows[0][0])).toEqual([" Ada ", " Ada ", " Ada ", "Bo"]);
    const all = queue.clear();
    expect(queue.files()).toEqual([]);
    all();
    await quiet(queue);
    expect(names()).toEqual(["a.csv", "b.csv", "c.csv", "d.csv"]);
    expect(queue.files()).toHaveLength(4);
  });
  it("goes on without a file whose search pattern takes too long, and washes the others again", async () => {
    let real = new Machine();
    const asked: string[] = [];
    const patience: (number | undefined)[] = [];
    const slow = {
      call: async <Kind extends Call>(call: Kind, input: Calls[Kind]["in"], time?: number): Promise<Calls[Kind]["out"]> => {
        if (call === "batch") {
          const { name } = input as Calls["batch"]["in"];
          asked.push(name);
          patience.push(time);
          if (name === "b.csv") {
            // The worker was ended, and with it went every table it had kept.
            real = new Machine();
            throw new MachineError({ problem: "tooSlow", detail: "" });
          }
        }
        return real.answer(call, input) as Calls[Kind]["out"];
      },
    };
    const queue = new Queue(slow, words, [], () => 7);
    queue.use(makeProgramme("p", "Slow", [{ id: "s", kind: "replace", columns: "all", find: "(a+)+$", replace: "", matchCase: false, wholeCell: false, pattern: true }], []));
    queue.add([file("a.csv", "Name\nAda\n"), file("b.csv", "Name\nBob\n"), file("c.csv", "Name\nCy\n")]);
    await quiet(queue);
    expect(queue.look().map(({ state, fault }) => [state, fault?.problem])).toEqual([["done", undefined], ["failed", "tooSlow"], ["done", undefined]]);
    expect(asked).toEqual(["a.csv", "b.csv", "a.csv", "c.csv"]);
    expect(patience).toEqual([7, 7, 7, 7]);
    const ids = queue.look().flatMap(({ id, state }) => (state === "done" ? [id] : []));
    expect((await slow.call("gather", { ids, options: exportDefaults, source: null, name: "all" })).rows).toBe(2);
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
    queue.remove([id]);
    open();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(queue.look()).toEqual([]);
    expect(forgotten).toEqual([id, id]);
  });
  it("washes a table again that was taken off and hung up while it was in the wash", async () => {
    const real = new Machine();
    let washes = 0;
    let open: () => void = () => undefined;
    const slow = {
      call: async <Kind extends Call>(call: Kind, input: Calls[Kind]["in"]): Promise<Calls[Kind]["out"]> => {
        const answer = (await real.answer(call, input)) as Calls[Kind]["out"];
        // The answer takes a while. By then the table has been forgotten.
        if (call === "batch" && (washes += 1) === 1) await new Promise<void>((resolve) => (open = resolve));
        return answer;
      },
    };
    const queue = new Queue(slow, words);
    queue.add([file("a.csv", "Name\nAda\n")]);
    await new Promise((resolve) => setTimeout(resolve, 30));
    const [{ id }] = queue.look();
    queue.remove([id])();
    expect(queue.look()).toMatchObject([{ id, state: "waiting" }]);
    await new Promise((resolve) => setTimeout(resolve, 30));
    open();
    await quiet(queue);
    expect(washes).toBe(2);
    expect((await slow.call("gather", { ids: [id], options: exportDefaults, source: null, name: "all" })).rows).toBe(1);
  });
});
