import { describe, expect, it } from "vitest";
import { inspect } from "@/engine/findings";
import { profileOf } from "@/engine/profile";
import { societyTable } from "@/engine/sample";
import { run } from "@/engine/steps";
import { isReady, jobFor, type Scene, toolKinds } from "./start-job";

const table = societyTable();
const profiles = table.columns.map(({ name }, place) => profileOf(table.cells[place], name));
const scene: Scene = { columns: table.columns, language: "en", report: { version: 1, columns: table.columns, profiles, findings: inspect(table, profiles) } };

describe("what a tool starts with", () => {
  it.each([["phones"], ["dates"], ["numbers"], ["merge"], ["fillers"], ["spaces"], ["letters"], ["doubles"]] as const)("does something useful at once: %s", (kind) => {
    const job = jobFor(kind, scene);
    expect(isReady(job)).toBe(true);
    expect(run(table, { id: "t", ...job }).changed).toBeGreaterThan(0);
  });
  it("works on the column it was opened from", () => {
    const own = ["c1"];
    for (const kind of toolKinds) {
      const job = jobFor(kind, scene, "c1");
      const columns = "column" in job ? [job.column] : job.kind === "sort" ? job.by.map(({ column }) => column) : "columns" in job && job.kind !== "layout" ? job.columns.slice(0, 1) : own;
      expect(columns).toEqual(own);
    }
  });
  it("waits for a choice where nothing can be guessed", () => {
    expect((["case", "replace", "fill", "filter", "lookup"] as const).map((kind) => isReady(jobFor(kind, { ...scene, report: null })))).toEqual([false, false, false, false, false]);
    const day = (value: string) => isReady({ kind: "filter", column: "c0", test: "before", value, values: [], matchCase: false, keep: true });
    expect([day(""), day("0002-04-08"), day("2026-04-08")]).toEqual([false, false, true]);
    expect(isReady(jobFor("sort", scene))).toBe(true);
    expect(isReady(jobFor("join", scene, "c8"))).toBe(true);
  });
  it("keeps the country of the phone numbers that was found out", () => {
    expect(jobFor("phones", scene)).toMatchObject({ columns: ["c2"], home: "1", style: "world" });
    expect(jobFor("phones", { ...scene, report: null })).toMatchObject({ columns: [], style: "world" });
  });
});
