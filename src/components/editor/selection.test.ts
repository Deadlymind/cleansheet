import { describe, expect, it } from "vitest";
import { at, boxOf, cellsIn, firstCell, fitting, press, type Selection } from "./selection";

const size = { rows: 100, columns: 5 };
const go = (from: Selection, keys: string, page = 10) =>
  keys.split(" ").reduce((now, name) => {
    const parts = name.split("+");
    return press(now, { key: parts[parts.length - 1], shift: parts.includes("Shift"), jump: parts.includes("Ctrl") }, size, page) ?? now;
  }, from);

describe("the selection", () => {
  it("moves with the arrows and stops at the edges", () => {
    expect(go(firstCell, "ArrowRight ArrowDown ArrowDown").active).toEqual({ row: 2, column: 1 });
    expect(go(firstCell, "ArrowLeft ArrowUp ArrowUp").active).toEqual({ row: -1, column: 0 });
    expect(go(firstCell, "Ctrl+End ArrowDown ArrowRight").active).toEqual({ row: 99, column: 4 });
    expect(go(at(3, 2), "Ctrl+ArrowUp").active.row).toBe(0);
    expect(go(at(0, 2), "Ctrl+ArrowUp").active.row).toBe(-1);
    expect(press(firstCell, { key: "x", shift: false, jump: false }, size, 10)).toBeNull();
  });
  it("turns pages without jumping over the first row", () => {
    expect(go(at(4, 0), "PageUp").active.row).toBe(0);
    expect(go(at(95, 0), "PageDown").active.row).toBe(99);
  });
  it("grows while Shift is held and becomes one cell again without it", () => {
    const grown = go(at(2, 2), "Shift+ArrowDown Shift+ArrowDown Shift+ArrowLeft");
    expect(boxOf(grown, size)).toEqual({ top: 2, bottom: 4, left: 1, right: 2 });
    expect(cellsIn(boxOf(grown, size))).toBe(6);
    expect(boxOf(go(grown, "ArrowDown"), size)).toEqual({ top: 5, bottom: 5, left: 1, right: 1 });
  });
  it("takes whole rows and columns", () => {
    expect(boxOf({ ...at(3, 1, "rows"), active: { row: 5, column: 1 } }, size)).toEqual({ top: 3, bottom: 5, left: 0, right: 4 });
    expect(boxOf(at(-1, 3, "columns"), size)).toEqual({ top: 0, bottom: 99, left: 3, right: 3 });
    expect(boxOf(at(-1, 3), size)).toBeNull();
    expect(boxOf(firstCell, { rows: 0, columns: 0 })).toBeNull();
  });
  it("shrinks with the table", () => {
    expect(fitting(at(80, 4), { rows: 10, columns: 2 }).active).toEqual({ row: 9, column: 1 });
    const kept = at(3, 1);
    expect(fitting(kept, size)).toBe(kept);
  });
});
