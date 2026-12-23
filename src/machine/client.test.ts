import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MachineClient } from "./client";
import { FakeWorker } from "./fake-worker";
import type { Ask } from "./types";

const ask: Ask = { sheet: "", reading: {}, steps: [], trial: null, search: "", touched: false };
const file = (text: string) => ({ name: "a.csv", file: new Blob([text]), language: "en", columnName: "Column {index}" });

describe("the way to the machine", () => {
  beforeEach(() => {
    FakeWorker.reset();
    vi.stubGlobal("Worker", FakeWorker);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives up on a question that never ends, and has the files open again", async () => {
    const client = new MachineClient();
    await client.call("open", { slot: "main", ...file("Name\nada\n") });
    await client.call("open", { slot: "second", ...file("Town\nYork\nHull\n") });
    FakeWorker.hangs = ({ call, in: input }) => call === "show" && (input as Ask).search === "slow";
    await expect(client.call("show", { ...ask, search: "slow" }, 40)).rejects.toMatchObject({ fault: { problem: "tooSlow" } });
    expect(FakeWorker.made.map(({ ended }) => ended)).toEqual([true, false]);
    expect(await client.call("show", ask)).toMatchObject({ rows: 1, columns: [{ name: "Name" }] });
    expect(await client.call("peek", { sheet: "", reading: {}, column: "c0", at: null })).toMatchObject({ rows: 2 });
  });
  it("answers what was waiting behind it, and the newer file wins", async () => {
    const client = new MachineClient();
    await client.call("open", { slot: "main", ...file("Name\nada\n") });
    FakeWorker.hangs = ({ call, in: input }) => call === "show" && (input as Ask).search === "slow";
    const slow = client.call("show", { ...ask, search: "slow" }, 40).catch(() => "given up");
    const next = client.call("open", { slot: "main", ...file("Town\nYork\n") });
    expect(await Promise.all([slow, next])).toEqual(["given up", { sheets: [""], hidden: [], sheet: "" }]);
    expect(await client.call("show", ask)).toMatchObject({ columns: [{ name: "Town" }] });
  });
  it("does not blame a question that only waits for its turn", async () => {
    const client = new MachineClient();
    const late = new Blob(["Name\nada\n"]);
    late.arrayBuffer = async () => {
      await new Promise((resolve) => setTimeout(resolve, 90));
      return new TextEncoder().encode("Name\nada\n").buffer;
    };
    const opened = client.call("open", { slot: "main", ...file(""), file: late });
    const shown = client.call("show", ask, 60);
    expect(await opened).toEqual({ sheets: [""], hidden: [], sheet: "" });
    expect(await shown).toMatchObject({ rows: 1 });
    expect(FakeWorker.made).toHaveLength(1);
  });
  it("runs the machine in the page when its worker does not come to life", async () => {
    FakeWorker.broken = true;
    const client = new MachineClient();
    await client.call("open", { slot: "main", ...file("Name\nada\n") });
    expect(await client.call("show", ask)).toMatchObject({ rows: 1 });
    await expect(client.call("open", { slot: "main", ...file("") })).rejects.toMatchObject({ fault: { problem: "empty" } });
    expect(FakeWorker.made).toHaveLength(1);
  });
});
