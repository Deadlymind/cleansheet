/** Which cells are selected, and how the keyboard moves through them. */

/** A cell by its place on screen. Row -1 is the heading. */
export type Spot = { readonly row: number; readonly column: number };
export type Selection = { readonly kind: "cells" | "rows" | "columns"; readonly anchor: Spot; readonly active: Spot };
/** The first and last row and column, all of them included. */
export type Box = { readonly top: number; readonly bottom: number; readonly left: number; readonly right: number };
export type Size = { readonly rows: number; readonly columns: number };

export const at = (row: number, column: number, kind: Selection["kind"] = "cells"): Selection => ({ kind, anchor: { row, column }, active: { row, column } });
export const firstCell = at(0, 0);

const between = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const inside = ({ row, column }: Spot, { rows, columns }: Size): Spot => ({ row: between(row, -1, rows - 1), column: between(column, 0, Math.max(0, columns - 1)) });
/** Rows and columns may have gone since something was selected. */
export function fitting(selection: Selection, size: Size): Selection {
  const [anchor, active] = [inside(selection.anchor, size), inside(selection.active, size)];
  const same = anchor.row === selection.anchor.row && anchor.column === selection.anchor.column && active.row === selection.active.row && active.column === selection.active.column;
  return same ? selection : { ...selection, anchor, active };
}

/** The selected part of the table, or null when only a heading is. */
export function boxOf({ kind, anchor, active }: Selection, { rows, columns }: Size): Box | null {
  if (!rows || !columns) return null;
  const [top, bottom] = [Math.min(anchor.row, active.row), Math.max(anchor.row, active.row)];
  const [left, right] = [Math.min(anchor.column, active.column), Math.max(anchor.column, active.column)];
  if (kind === "columns") return { top: 0, bottom: rows - 1, left, right };
  if (bottom < 0) return null;
  return kind === "rows" ? { top: Math.max(0, top), bottom, left: 0, right: columns - 1 } : { top: Math.max(0, top), bottom, left, right };
}
export const cellsIn = (box: Box | null): number => (box ? (box.bottom - box.top + 1) * (box.right - box.left + 1) : 0);

export type Press = { key: string; shift: boolean; jump: boolean };
/** Where a key leads to, or null for a key that does not move. `page` is how many rows fit on the screen. */
export function press(selection: Selection, { key, shift, jump }: Press, size: Size, page: number): Selection | null {
  const { row, column } = selection.active;
  const [lastRow, lastColumn] = [size.rows - 1, size.columns - 1];
  const targets: Partial<Record<string, Spot>> = {
    ArrowUp: { row: jump ? (row > 0 ? 0 : -1) : row - 1, column },
    ArrowDown: { row: jump ? lastRow : row + 1, column },
    ArrowLeft: { row, column: jump ? 0 : column - 1 },
    ArrowRight: { row, column: jump ? lastColumn : column + 1 },
    PageUp: { row: row < 0 ? -1 : Math.max(0, row - page), column },
    PageDown: { row: row + page, column },
    Home: { row: jump ? 0 : row, column: 0 },
    End: { row: jump ? lastRow : row, column: lastColumn },
  };
  const target = targets[key];
  if (!target) return null;
  const active = inside(target, size);
  if (!shift || active.row < 0) return { kind: "cells", anchor: active, active };
  return { ...selection, active };
}
