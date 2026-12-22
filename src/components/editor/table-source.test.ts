import { afterEach, describe, expect, it, vi } from "vitest";
import { societyCsv } from "@/engine/sample";
import type { Step } from "@/engine/steps";
import { FakeWorker } from "@/machine/fake-worker";
import type { Ask } from "@/machine/types";
import { type Seen, TableSource } from "./table-source";

const plain: Ask = { sheet: "", reading: {}, steps: [], trial: null, search: "", touched: false };
const until = (source: TableSource, test: (seen: Seen) => boolean): Promise<Seen> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("It never happened")), 5000);
    const look = () => {
      if (!test(source.look())) return;
      clearTimeout(timer);
      stop();
      resolve(source.look());
    };
    const stop = source.subscribe(look);
    look();
  });
const open = async (text: string, source = new TableSource()) => {
  await source.open({ name: "a.csv", file: new Blob([text]), language: "en", columnName: "Column {index}" });
  source.show(plain);
  await until(source, ({ report }) => report !== null);
  return source;
};
const upper: Step = { id: "u", kind: "case", columns: ["c0"], mode: "upper", onlyFlat: false };

const pattern = (id: string, find: string): Step => ({ id, kind: "replace", columns: "all", find, replace: "", matchCase: false, wholeCell: false, pattern: true });

describe("the table of the editor", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("leaves out a search pattern that never comes to an end, and blames no other", async () => {
    FakeWorker.reset();
    vi.stubGlobal("Worker", FakeWorker);
    const quick = pattern("q", "a$");
    const slow = pattern("s", "slow");
    FakeWorker.hangs = ({ call, in: input }) => {
      const { steps, trial } = input as Ask;
      return call === "show" && [...steps, trial?.step].some((step) => step?.kind === "replace" && step.find === slow.find && !step.off);
    };
    const source = await open("Name\nada\n", new TableSource(40));
    source.show({ ...plain, steps: [quick] });
    await until(source, ({ ask, busy }) => ask?.steps.length === 1 && !busy);
    // As a trial it only leaves the table as it was.
    source.show({ ...plain, steps: [quick], trial: { step: slow, at: 1 } });
    const tried = await until(source, ({ slow: list, busy }) => list.length > 0 && !busy);
    expect(tried).toMatchObject({ slow: [slow], fault: null, shown: { trial: null } });
    expect(source.row(0)?.cells).toEqual(["ad"]);
    // In the list the steps around it go on working, and nothing has to be waited for a second time.
    const workers = FakeWorker.made.length;
    source.show({ ...plain, steps: [quick, slow, upper] });
    const listed = await until(source, ({ ask, busy }) => ask?.steps.length === 3 && !busy);
    expect(listed.shown?.outcomes).toMatchObject([{ changed: 1 }, null, { changed: 1 }]);
    expect(source.row(0)?.cells).toEqual(["AD"]);
    expect(FakeWorker.made).toHaveLength(workers);
  });
  it("brings the first rows with the table, and the findings with stains after that", async () => {
    const source = await open(societyCsv());
    const { shown, report } = source.look();
    expect(shown).toMatchObject({ rows: 164, size: { rows: 164, columns: 9 } });
    expect(report?.findings.length).toBeGreaterThan(5);
    expect(report?.columns.map(({ id }) => id)).toEqual(shown?.columns.map(({ id }) => id));
    await until(source, () => source.row(2)?.stains?.[0] === "spaces");
    expect(source.row(100)).toBeUndefined();
    source.want(90, 130);
    await until(source, () => source.row(129) !== undefined);
    expect(source.row(500)).toBeUndefined();
  });
  it("knows which texts a step has changed", async () => {
    const source = await open("Name,Town\nada,Leeds\nBOB,York\n");
    source.show({ ...plain, steps: [upper] });
    const { fresh } = await until(source, ({ ask }) => ask?.steps.length === 1);
    expect([...fresh]).toEqual(["0 c0"]);
    // Searching changes no text.
    source.show({ ...plain, steps: source.look().ask?.steps ?? [], search: "ada" });
    expect((await until(source, ({ ask }) => ask?.search === "ada")).fresh.size).toBe(0);
  });
  it("answers only the newest of many questions", async () => {
    const source = await open("Name\nada\nbob\n");
    const versions = new Set<number>();
    source.subscribe(() => versions.add(source.look().shown?.version ?? 0));
    for (const search of ["a", "ad", "ada", "bob"]) source.show({ ...plain, search });
    await until(source, ({ ask, busy }) => ask?.search === "bob" && !busy);
    expect(source.row(0)?.cells).toEqual(["bob"]);
    expect(versions.size).toBeLessThan(4);
  });
  it("does not mix up two files", async () => {
    const source = await open("Name\nada\n");
    const old = source.look().file;
    const next = await source.open({ name: "b.csv", file: new Blob(["Town\nYork\n"]), language: "en", columnName: "" });
    source.show(plain, old);
    expect(source.look().busy).toBe(false);
    source.show(plain, next?.token);
    const { columns } = await source.reported();
    expect(columns.map(({ name }) => name)).toEqual(["Town"]);
    expect(source.look().file).toBe(next?.token ?? -1);
  });
  it("shows typed texts at once", async () => {
    const source = await open("Name,Town\nada,Leeds\n");
    source.write([{ row: 0, column: "c1", value: "Hull" }]);
    expect(source.row(0)?.cells).toEqual(["ada", "Hull"]);
  });
  it("keeps the open table when the next file cannot be read, and says why a sheet cannot be shown", async () => {
    const source = await open("Name\nada\n");
    await expect(source.open({ name: "b.csv", file: new Blob([""]), language: "en", columnName: "" })).rejects.toMatchObject({ fault: { problem: "empty" } });
    expect(source.row(0)?.cells).toEqual(["ada"]);
    source.show({ ...plain, reading: { encoding: "no such thing" } });
    expect((await until(source, ({ fault }) => fault !== null)).shown).toBeNull();
    source.show(plain);
    expect((await until(source, ({ shown }) => shown !== null)).fault).toBeNull();
  });
});
