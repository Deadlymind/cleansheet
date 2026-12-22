import { describe, expect, it } from "vitest";
import { columnsShown, heightOf, landing, rowsShown, scrollFor } from "./grid-window";

describe("the part of a table on screen", () => {
  const short = { count: 1000, height: 34 };
  it("draws the rows in view and a few around them", () => {
    expect(rowsShown(0, 340, short, 2)).toEqual({ from: 0, to: 12, offset: 0 });
    expect(rowsShown(3400, 340, short, 2)).toEqual({ from: 98, to: 112, offset: 98 * 34 });
    expect(rowsShown(33_660, 340, short, 2)).toMatchObject({ from: 988, to: 1000 });
    expect(rowsShown(0, 340, { count: 0, height: 34 })).toEqual({ from: 0, to: 0, offset: 0 });
  });
  it("reaches the last row of a table that is taller than any box", () => {
    const long = { count: 1_048_575, height: 34 };
    const drawn = heightOf(long);
    expect(drawn).toBe(15_000_000);
    const room = 600;
    expect(rowsShown(0, room, long, 0).from).toBe(0);
    const end = rowsShown(drawn - room, room, long, 0);
    expect(end.to).toBe(long.count);
    // The last row ends where the scroller ends.
    expect(end.offset + (end.to - end.from) * long.height).toBeCloseTo(drawn, 3);
    for (const row of [0, 500_000, long.count - 1]) {
      const top = scrollFor(row, 7_000_000, room, long) ?? 7_000_000;
      const { from, to } = rowsShown(top, room, long, 0);
      expect(from).toBeLessThan(row + 1);
      expect(to).toBeGreaterThan(row);
    }
  });
  it("scrolls only as far as it has to", () => {
    expect(scrollFor(5, 0, 340, short)).toBeNull();
    expect(scrollFor(10, 0, 340, short)).toBe(34);
    expect(scrollFor(3, 340, 340, short)).toBe(102);
  });
  it("draws the columns in view", () => {
    const edges = [0, 100, 250, 300, 500];
    expect(columnsShown(0, 200, edges, 0)).toEqual({ from: 0, to: 2 });
    expect(columnsShown(260, 60, edges, 0)).toEqual({ from: 2, to: 4 });
    expect(columnsShown(260, 60, edges)).toEqual({ from: 1, to: 4 });
    expect(columnsShown(0, 200, [0])).toEqual({ from: 0, to: 0 });
  });
  it("drops a dragged column past every neighbour whose middle its front edge has crossed", () => {
    const edges = [0, 100, 200, 300, 400];
    expect(landing(0, 40, edges)).toBe(0);
    expect(landing(0, 60, edges)).toBe(1);
    expect(landing(0, 140, edges)).toBe(1);
    expect(landing(0, 900, edges)).toBe(3);
    expect(landing(3, -49, edges)).toBe(3);
    expect(landing(3, -160, edges)).toBe(1);
    expect(landing(3, -260, edges)).toBe(0);
    // A wide column only has to reach the middle of a narrow one, not to cover it.
    expect(landing(1, -30, [0, 60, 360])).toBe(1);
    expect(landing(1, -31, [0, 60, 360])).toBe(0);
  });
});
