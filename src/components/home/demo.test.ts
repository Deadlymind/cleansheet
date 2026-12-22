import { describe, expect, it } from "vitest";
import { inspect } from "@/engine/findings";
import { profileOf } from "@/engine/profile";
import { hangingPart, societyTable } from "@/engine/sample";
import { demo, demoSteps, lastChange, pending, phoneJob } from "./demo";

describe("the wash on the home page", () => {
  it("finds something to do for each of its steps", () => {
    const { counts } = demo();
    expect(counts).toHaveLength(demoSteps.length);
    for (const [index, { count }] of counts.entries()) expect(count, demoSteps[index]).toBeGreaterThan(0);
  });

  it("ends with seven clean rows", () => {
    const { rows } = demo();
    const left = rows.filter(({ gone }) => !gone).map(({ cells }) => cells.map(({ texts }) => texts.at(-1)));
    expect(left).toEqual([
      ["Nell Fairweather", "New York", "+12125550143", "2026-01-15", "7", "12.00"],
      ["Otto Blume", "New York", "+12125550119", "2026-02-03", "12", "12.00"],
      ["Paz García", "New York", "+12125550187", "2026-02-28", "3", "12.00"],
      ["Ida Sommer", "Boston", "+16175550163", "2026-03-19", "21", "12.00"],
      ["Hugo López", "Boston", "+16175550128", "2026-03-22", "5", "12.00"],
      ["Wren Abernathy", "London", "+442079460102", "2026-04-02", "9", "12.00"],
      ["Bea Okafor", "Chicago", "+13125550176", "2026-04-11", "34", "12.00"],
    ]);
  });

  it("leaves the dirt of a step that is switched off, and still counts it", () => {
    const { rows, counts } = demo(new Set(["phones"]));
    const phone = rows[0].cells[2];
    expect(phone.texts.at(-1)).toBe("(212) 555-0143");
    expect(counts[demoSteps.indexOf("phones")].count).toBeGreaterThan(0);
    expect(pending(phone.marks, 7, new Set(["phones"]))).toEqual([5]);
    // Without the same way of writing the phones, the second Otto Blume does not look like the first.
    expect(rows[7].gone).toBe(0);
  });

  it("shows the top of the file that opens in the editor, and its phone step", () => {
    const whole = societyTable();
    const part = hangingPart();
    part.cells.forEach((cells, column) => expect(whole.cells[column].slice(0, part.rows.length)).toEqual(cells));
    const findings = inspect(whole, whole.columns.map(({ name }, column) => profileOf(whole.cells[column], name)));
    expect(findings.find(({ kind }) => kind === "phones")?.job).toEqual(phoneJob);
  });

  it("knows which step changed a cell last", () => {
    const { rows } = demo();
    const name = rows[2].cells[0];
    expect(name.texts[0]).toBe("  Otto  Blume");
    expect(lastChange(name, 1)).toBe(0);
    expect(lastChange(name, 7)).toBe(2);
    expect(pending(name.marks, 1, new Set())).toEqual([2]);
    expect(pending(name.marks, 2, new Set())).toEqual([]);
  });
});
