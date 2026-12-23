"use client";
import { memo, type ReactNode } from "react";
import { Creases, Ring, Spaced } from "@/components/marks";
import { isBlank } from "@/engine/table";
import { vars } from "@/lib/vars";
import type { ShownColumn, ShownRow, Stain } from "@/machine/types";
import { stainName } from "./finding-words";

/** A column that is on screen. */
export type Across = { id: string; place: number; width: number; numeric: boolean; crumpled: boolean; state: ShownColumn["state"] };

const rings: Partial<Record<Stain, "ochre" | "red">> = { spaces: "ochre", spelling: "ochre", letters: "red", lost: "red", stray: "red", doubtful: "ochre", unread: "red", broken: "red" };
/** Longer texts are cut before they reach the page: nobody can read them in a cell. */
const longest = 400;

/** The text with every hit of the search marked. */
function Hits({ text, search }: { text: string; search: string }) {
  const parts: ReactNode[] = [];
  const [where, what] = [text.toLowerCase(), search.toLowerCase()];
  let from = 0;
  for (let at = where.indexOf(what); at >= 0 && parts.length < 40; at = where.indexOf(what, from)) {
    parts.push(text.slice(from, at), <mark key={at}>{text.slice(at, at + what.length)}</mark>);
    from = at + what.length;
  }
  return parts.length ? [...parts, text.slice(from)] : text;
}

type CellProps = { name: string; across: Across; text: string; was: string | undefined; stain: Stain | undefined; row: number; chosen: boolean; lit: boolean; search: string; lead: number };
function Cell({ name, across: { place, width, numeric, crumpled, state }, text, was, stain, row, chosen, lit, search, lead }: CellProps) {
  const short = text.length > longest ? `${text.slice(0, longest)}…` : text;
  const tone = stain && rings[stain];
  return (
    <div
      role="gridcell"
      id={name}
      aria-colindex={place + 2}
      aria-selected={chosen}
      className="grid-cell"
      data-number={numeric || undefined}
      data-lit={lit || undefined}
      data-changed={was !== undefined || undefined}
      data-state={state}
      title={stain && stainName(stain)}
      style={{ width, marginInlineStart: lead || undefined, ...vars({ "--c": place }) }}
    >
      {crumpled && !isBlank(text) ? <Creases net={place} row={row} /> : null}
      {tone ? (
        <span className="grid-ring" style={{ width: Math.max(74, Math.min(width + 6, 126, 34 + short.length * 8)), [numeric ? "right" : "left"]: ((row * 13) % 5) * 4 - 10 }}>
          <Ring seed={row * 3 + place} tone={tone} />
        </span>
      ) : null}
      <span className="grid-text" dir="auto">
        {search ? <Hits text={short} search={search} /> : stain === "spaces" || stain === "letters" ? <Spaced text={short} /> : short}
      </span>
      {was === undefined ? null : (
        <del className="grid-was" dir="auto">
          <Spaced text={was.slice(0, longest)} />
        </del>
      )}
    </div>
  );
}

type LineProps = {
  /** The start of the name of each cell, for the screen reader's place in the grid. */
  name: string;
  row: ShownRow | undefined;
  index: number;
  across: readonly Across[];
  /** Room for the columns to the left that are not drawn. */
  lead: number;
  /** The selected columns in this row, or none. */
  from: number;
  to: number;
  search: string;
  /** Cells that have just changed, and which of the two animations shows it. */
  fresh: ReadonlySet<string> | null;
  wave: number;
  /** How far down the screen it is. The light runs from top to bottom. */
  delay: number;
  /** Only so that the row is drawn anew in another language. */
  language: string;
};
export const GridLine = memo(function GridLine({ name, row, index, across, lead, from, to, search, fresh, wave, delay }: LineProps) {
  return (
    <div
      role="row"
      aria-rowindex={index + 2}
      className="grid-row"
      data-state={row?.state}
      data-blank={row?.cells.every(isBlank) || undefined}
      data-chosen={from <= to || undefined}
      style={fresh ? vars({ "--delay": `${delay * 16}ms`, "--lit": `lit-${wave % 2}` }) : undefined}
    >
      <div role="rowheader" aria-colindex={1} className="grid-number">
        {row ? row.id + 1 : ""}
      </div>
      {across.map((column, order) => (
        <Cell
          key={column.id}
          name={`${name}${index}-${column.place}`}
          across={column}
          text={row?.cells[column.place] ?? ""}
          was={row?.was?.[column.place]}
          stain={row?.stains?.[column.place]}
          row={index}
          chosen={column.place >= from && column.place <= to}
          lit={Boolean(row && fresh?.has(`${row.id} ${column.id}`))}
          search={search}
          lead={order ? 0 : lead}
        />
      ))}
    </div>
  );
});
