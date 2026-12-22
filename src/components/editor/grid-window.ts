/** Which part of a long table is on screen. Only that part is drawn. */

/**
 * No browser can lay out a box of any height: Firefox gives up at 17.8 million pixels, and a table with a
 * million rows is taller than that. Beyond this height the scroll bar moves faster than the rows do.
 */
const tallest = 15_000_000;

export type Rows = { count: number; height: number };
export const heightOf = ({ count, height }: Rows): number => Math.min(tallest, count * height);

/** How far down the table really is when the scroller stands at `top`. */
function depth(top: number, room: number, rows: Rows): number {
  const [all, drawn] = [rows.count * rows.height, heightOf(rows)];
  if (all <= drawn) return top;
  return drawn > room ? (Math.min(top, drawn - room) / (drawn - room)) * (all - room) : 0;
}

/** The rows to draw, and where the first of them goes. `spare` rows above and below are ready for the next move. */
export function rowsShown(top: number, room: number, rows: Rows, spare = 8): { from: number; to: number; offset: number } {
  const deep = depth(top, room, rows);
  const from = Math.max(0, Math.min(rows.count, Math.floor(deep / rows.height)) - spare);
  const to = Math.min(rows.count, Math.ceil((deep + room) / rows.height) + spare);
  return { from, to, offset: top - deep + from * rows.height };
}

/** Where to scroll so that a row is on screen, or null when it is there already. */
export function scrollFor(row: number, top: number, room: number, rows: Rows): number | null {
  const deep = depth(top, room, rows);
  const [upper, lower] = [row * rows.height, (row + 1) * rows.height - room];
  const wanted = deep > upper ? upper : deep < lower ? lower : null;
  if (wanted === null) return null;
  const [all, drawn] = [rows.count * rows.height, heightOf(rows)];
  return all <= drawn ? wanted : (wanted / (all - room)) * (drawn - room);
}

/** The columns to draw between two places across the table. `edges` holds where each column starts, and the end of the last. */
export function columnsShown(left: number, room: number, edges: readonly number[], spare = 1): { from: number; to: number } {
  const count = edges.length - 1;
  let from = 0;
  while (from < count - 1 && edges[from + 1] <= left) from += 1;
  let to = from;
  while (to < count && edges[to] < left + room) to += 1;
  return { from: Math.max(0, from - spare), to: Math.min(count, to + spare) };
}

/** Where a column lands when it is dragged by `by` pixels: past every neighbour whose middle its front edge has crossed. */
export function landing(column: number, by: number, edges: readonly number[]): number {
  const middle = (place: number) => (edges[place] + edges[place + 1]) / 2;
  let to = column;
  while (by < 0 && to > 0 && edges[column] + by < middle(to - 1)) to -= 1;
  while (by > 0 && to < edges.length - 2 && edges[column + 1] + by > middle(to + 1)) to += 1;
  return to;
}
