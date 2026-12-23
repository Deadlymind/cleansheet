import { describe, expect, it } from "vitest";
import type { Job, Step } from "@/engine/steps";
import { addStep, checksLast, isTouched, lastDone, namesAlong, removeStep, replaceStep, sheetOf, startWork, switchStep, withSheet } from "./work";

const step = (id: string, job: Job): Step => ({ id, ...job });
const edit = (id: string, row: number, value: string, column = "c0") => step(id, { kind: "edit", cells: [{ row, column, value }] });

describe("the work on a file", () => {
  it("keeps the steps of every sheet apart", () => {
    const first = withSheet(startWork("Orders"), { steps: [edit("a", 0, "x")] });
    const second = withSheet({ ...first, sheet: "Reps" }, { reading: { heading: 3 } });
    expect(sheetOf(second)).toEqual({ reading: { heading: 3 }, steps: [] });
    expect(sheetOf(second, "Orders").steps).toHaveLength(1);
    expect([isTouched(startWork("Orders")), isTouched(first)]).toEqual([false, true]);
  });
  it("joins small changes by hand that follow each other", () => {
    let steps = addStep([], edit("a", 0, "x"));
    steps = addStep(steps, edit("b", 1, "y"));
    steps = addStep(steps, edit("c", 0, "z"));
    expect(steps).toEqual([step("a", { kind: "edit", cells: [{ row: 0, column: "c0", value: "z" }, { row: 1, column: "c0", value: "y" }] })]);
    steps = addStep(steps, step("d", { kind: "rename", column: "c0", name: "One" }));
    steps = addStep(steps, step("e", { kind: "rename", column: "c0", name: "Two" }));
    steps = addStep(steps, step("f", { kind: "rename", column: "c1", name: "Three" }));
    expect(steps.map(({ id }) => id)).toEqual(["a", "d", "f"]);
    expect(steps[1]).toMatchObject({ name: "Two" });
    // A step that is switched off is not added to.
    steps = addStep(switchStep(steps, "f"), step("g", { kind: "rename", column: "c1", name: "Four" }));
    expect(steps.map(({ id }) => id)).toEqual(["a", "d", "f", "g"]);
  });
  it("keeps checks behind everything that changes the table", () => {
    const check = (id: string) => step(id, { kind: "check", columns: ["c0"], test: "filled", values: [] });
    let steps = addStep([edit("a", 0, "x")], check("b"));
    steps = addStep(steps, edit("c", 1, "y"));
    steps = addStep(steps, step("d", { kind: "blankRows" }));
    steps = addStep(steps, check("e"));
    expect(steps.map(({ id }) => id)).toEqual(["a", "d", "b", "e"]);
    expect(steps[0]).toMatchObject({ cells: [{ row: 0 }, { row: 1 }] });
    expect(lastDone(steps)?.id).toBe("d");
    expect(checksLast([check("x"), ...steps, edit("z", 4, "z")]).map(({ id }) => id)).toEqual(["a", "d", "z", "x", "b", "e"]);
  });
  it("switches, replaces and removes steps", () => {
    const steps = [edit("a", 0, "x"), step("b", { kind: "blankRows" })];
    const off = switchStep(steps, "b");
    expect(off[1].off).toBe(true);
    expect(switchStep(off, "b")).toEqual(steps);
    expect(replaceStep(steps, edit("a", 5, "y"))[0]).toMatchObject({ cells: [{ row: 5 }] });
    expect(removeStep(steps, "a").map(({ id }) => id)).toEqual(["b"]);
  });
  it("knows what a column was called when a step ran", () => {
    const names = namesAlong(
      [{ id: "c0", name: "Name" }, { id: "c1", name: "StraÃŸe" }],
      [
        step("a", { kind: "letters", columns: "all" }),
        step("b", { kind: "split", column: "c0", by: " ", at: "first", names: ["First", "Last"], keep: false }),
        step("c", { kind: "rename", column: "b.1", name: "Surname" }),
        { ...step("d", { kind: "rename", column: "c1", name: "Road" }), off: true },
      ],
    );
    expect(names[0].get("c1")).toBe("StraÃŸe");
    expect(names[1].get("c1")).toBe("Straße");
    expect([names[2].get("b.1"), names[3].get("b.1")]).toEqual(["Last", "Surname"]);
    expect(names[4].get("c1")).toBe("Straße");
  });
  it("takes a heading from the table that only the cells below it explain", () => {
    // Å with a space behind it is a sound letter in Norway, and what is left of a Š in Croatia.
    const [garbled, mended] = ["Å\u00a0ifra", "Šifra"].map((name) => [{ id: "c0", name }]);
    const steps = [step("a", { kind: "letters", columns: "all" })];
    expect(namesAlong(garbled, steps, mended)[1].get("c0")).toBe("Šifra");
    expect(namesAlong(garbled, steps, garbled)[1].get("c0")).toBe("Å\u00a0ifra");
  });
});
